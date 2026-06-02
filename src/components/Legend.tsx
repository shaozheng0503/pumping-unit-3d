export default function Legend() {
  return (
    <div style={{
      position: 'absolute', top: 80, left: 12, padding: '10px 12px',
      background: 'rgba(15,30,55,0.85)', border: '1px solid #2d4870',
      borderRadius: 8, color: '#cfd6df', fontSize: 11, lineHeight: 1.7,
      backdropFilter: 'blur(8px)', maxWidth: 200,
    }}>
      <div style={{ color: '#ffce3a', fontWeight: 700, marginBottom: 4 }}>图例</div>
      <Row color="#d9a441" label="游梁 / 曲柄 / 连杆" />
      <Row color="#c0693a" label="驴头 / 电机" />
      <Row color="#cfd6df" label="钢制结构 (A字支架等)" />
      <Row color="#3a1f0a" label="原油" />
      <Row color="#ffce3a" label="阀 (固定/游动)" />
      <Row color="#4a3a2a" label="地层" />
    </div>
  )
}

function Row({ color, label }: { color: string; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{
        display: 'inline-block', width: 12, height: 12, borderRadius: 2,
        background: color, border: '1px solid rgba(255,255,255,0.2)',
      }} />
      <span>{label}</span>
    </div>
  )
}
