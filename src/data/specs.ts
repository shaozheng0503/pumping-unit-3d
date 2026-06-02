// 抽油机与抽油泵参数 / 部件树 / 颜色定义
export type PumpParams = {
  /** 冲次：每分钟抽吸次数 */
  strokesPerMin: number
  /** 冲程长度：游梁摆动对应的悬绳器上下行程 (m) */
  strokeLength: number
  /** 曲柄半径 (m) */
  crankRadius: number
  /** 后连杆长度 (m) - 游梁尾部到曲柄销 */
  pitmanLength: number
  /** 游梁长度 (m) - 后支点到前支点 */
  beamLength: number
  /** 前臂 (驴头中心到游梁中支点) (m) */
  horseHeadArm: number
  /** 后臂 (游梁中支点到后连杆连接点) (m) */
  rearArm: number
  /** 抽油杆柱长度 (m) */
  rodStringLength: number
  /** 抽油泵下入深度 (m) */
  pumpDepth: number
  /** 泵径 (mm) */
  pumpDiameter: number
  /** 柱塞长度 (m) */
  plungerLength: number
  /** 冲程利用率 0~1 */
  pumpEfficiency: number
  /** 是否动画运行 */
  running: boolean
}

export const defaultParams: PumpParams = {
  strokesPerMin: 8,
  strokeLength: 3.0,
  crankRadius: 1.0,
  pitmanLength: 3.5,
  beamLength: 9.0,
  horseHeadArm: 3.0,
  rearArm: 3.0,
  rodStringLength: 60,
  pumpDepth: 1500,
  pumpDiameter: 44,
  plungerLength: 1.2,
  pumpEfficiency: 0.75,
  running: true,
}

// 部件元数据：用于悬停显示
export const partCatalog: Record<string, { zh: string; en: string; desc: string }> = {
  foundation:  { zh: '混凝土底座', en: 'Concrete Foundation',  desc: '承受抽油机全部静、动载荷' },
  samsonPost: { zh: 'A 字支架',   en: 'Samson Post',         desc: '支撑游梁中部的钢制 A 字形支架' },
  beam:        { zh: '游梁',       en: 'Walking Beam',        desc: '绕中支点往复摆动的主梁' },
  horseHead:   { zh: '驴头',       en: 'Horse Head',          desc: '前端的弧形件，引导悬绳保持垂直' },
  pitman:      { zh: '连杆(后)',   en: 'Pitman Arm',          desc: '连接曲柄销与游梁尾部' },
  crank:       { zh: '曲柄',       en: 'Crank',               desc: '由减速箱驱动，做匀速圆周运动' },
  gearBox:     { zh: '减速箱',     en: 'Gear Reducer',        desc: '电机→抽油机曲柄的减速传动' },
  motor:       { zh: '电机',       en: 'Prime Mover',         desc: '电动机（通常为三相异步）' },
  bridle:      { zh: '悬绳 / 悬绳器', en: 'Bridle / Polished Rod', desc: '悬挂抽油杆柱，驴头摆动时上下运动' },
  rodString:   { zh: '抽油杆柱',   en: 'Sucker Rod String',   desc: '连接地面与井下泵的传力杆柱' },
  casing:      { zh: '油管 / 套管', en: 'Tubing / Casing',    desc: '油流通道及井身结构' },
  walkingBeamBearing: { zh: '游梁中支点 (中央轴承)', en: 'Center Bearing', desc: '游梁绕其做微小角度摆动' },
  pumpBarrel:  { zh: '泵筒',       en: 'Pump Barrel',         desc: '柱塞往复运动的精密缸体' },
  plunger:     { zh: '柱塞',       en: 'Plunger',             desc: '与泵筒配合，将液体举升至地面' },
  standingValve: { zh: '固定阀 (底阀)', en: 'Standing Valve',   desc: '下冲程开启吸油，上冲程关闭' },
  travelingValve: { zh: '游动阀 (顶阀)', en: 'Traveling Valve', desc: '上冲程关闭排油，下冲程开启' },
  crudeOil:    { zh: '原油',       en: 'Crude Oil',           desc: '从地层举升到地面的产物' },
  formation:   { zh: '储油层',     en: 'Oil Reservoir',       desc: '地下含油岩层（示意）' },
}

// 配色
export const palette = {
  steel:      '#cfd6df',
  steelDark:  '#7c8a9a',
  rust:       '#c0693a',
  rustDark:   '#7d3f1d',
  motor:      '#3a5d8f',
  concrete:   '#9aa0a6',
  beam:       '#d9a441',
  beamDark:   '#7a5717',
  rod:        '#6a6f78',
  oil:        '#3a1f0a',
  oilBright:  '#a3541c',
  fluid:      '#5b8b3a',
  formation:  '#4a3a2a',
  highlight:  '#ffce3a',
}
