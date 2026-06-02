/**
 * 游梁式抽油机运动学（Mark II / Conventional Unit）
 *
 * 几何与坐标约定（世界坐标系，右手，Y 向上）：
 *   - 中支点 O 在 (0, pivotY, 0)
 *   - 游梁沿 -X 方向延伸到驴头（井口侧），沿 +X 方向延伸到尾部（曲柄/电机侧）
 *   - 曲柄中心在 (rearArm, crankCenterY, 0)   ←  与游梁尾端同 x
 *   - 曲柄轴沿 X 方向，曲柄在 YZ 平面内旋转
 *   - 曲柄销位置: (rearArm, crankCenterY + R·cosθ, R·sinθ)
 *   - 游梁尾端:  (rearArm, pivotY + rearArm·sinφ, 0)   [φ 摆角]
 *   - 驴头:      (-horseHeadArm·cosφ, pivotY - horseHeadArm·sinφ, 0)
 *   - 井口:      (wellheadX, 0, 0)         井口偏 -X（驴头方向）
 *   - 泵筒:      从 pumpTopY 到 pumpBottomY（井下）
 *
 * 约束：
 *   |游梁尾端 - 曲柄销| = pitmanLength  → 数值求 φ
 *   悬绳器 (polished rod) 沿井口竖直方向，x = wellheadX
 *   悬绳器 y 由驴头切点 + 悬绳长度决定（驴头弧面几何）
 *
 * 抽油杆柱是刚体：上端 = 悬绳器，下端 = 上端 - rodStringLength
 * 柱塞在抽油杆下端，长度 plungerLength
 */

export type KinematicOut = {
  /** 驴头中心 y */
  horseHeadY: number
  /** 驴头中心 x（摆动时 x 在 ±horseHeadArm·sin(φ) 范围内小幅变化） */
  horseHeadX: number
  /** 悬绳器 y（光杆夹头） */
  polishedRodY: number
  /** 悬绳器 x（应等于 wellheadX） */
  polishedRodX: number
  /** 悬绳与竖直方向夹角（rad） */
  bridleAngle: number
  /** 柱塞 y（中心点） */
  plungerY: number
  /** 悬绳器速度（m/s），上为正 */
  polishedRodV: number
  /** 柱塞速度（m/s） */
  plungerV: number
  /** 曲柄角（rad） */
  crankAngle: number
  /** 游梁摆角 φ（rad） */
  beamAngle: number
  /** 上冲程 */
  isUpStroke: boolean
}

export type Geometry = {
  pivotY: number
  crankCenterY: number
  wellheadX: number
  wellheadY: number
  horseArcRadius: number
  bridleLength: number
  pumpTopY: number
  pumpBottomY: number
  rodStringLength: number
  plungerLength: number
}

export type MechanismParams = {
  crankRadius: number
  pitmanLength: number
  rearArm: number
  horseHeadArm: number
}

export function kinematics(
  theta: number,
  prevPhi: number,
  mech: MechanismParams,
  geo: Geometry,
): KinematicOut {
  const { crankRadius, pitmanLength, rearArm, horseHeadArm } = mech
  const { pivotY, crankCenterY, wellheadX, wellheadY, horseArcRadius, bridleLength,
          pumpTopY, pumpBottomY, rodStringLength, plungerLength } = geo

  // 1) 曲柄销（世界坐标）
  const pinX = rearArm
  const pinY = crankCenterY + crankRadius * Math.cos(theta)
  const pinZ = crankRadius * Math.sin(theta)

  // 2) 解游梁摆角 φ（用上一步 phi 作初值，保证连续）
  let phi = prevPhi
  for (let i = 0; i < 12; i++) {
    const tY = pivotY + rearArm * Math.sin(phi)
    const tX = rearArm
    const dx = tX - pinX
    const dy = tY - pinY
    const dz = 0 - pinZ
    const f = dx * dx + dy * dy + dz * dz - pitmanLength * pitmanLength
    // df/dphi = 2 * dy * (rearArm * cosφ)
    const df = 2 * dy * (rearArm * Math.cos(phi))
    if (Math.abs(df) < 1e-8) break
    const d = f / df
    phi -= d
    if (Math.abs(d) < 1e-10) break
  }

  // 3) 驴头中心（绕中支点摆 φ，沿 -X 方向 horseHeadArm 处的点）
  //    摆动: 游梁上点 (x0, 0) → (x0·cosφ, x0·sinφ)   但 cosφ≈1，sinφ≈φ
  //    所以 y = pivotY + x0·sinφ, x = x0·cosφ
  //    取 x0 = -horseHeadArm（驴头在 -X 方向）
  const horseHeadX = -horseHeadArm * Math.cos(phi)
  const horseHeadY = pivotY + (-horseHeadArm) * Math.sin(phi)

  // 4) 悬绳器（约束在井口竖直线 x=wellheadX 上）
  //    物理：悬绳绕过驴头弧面下沿
  //    切点 T = (H_x, H_y - R_h, 0)   在驴头正下方
  //    悬绳器 P = (wellheadX, P_y, 0)
  //    |TP| = bridleLength
  //    → (wellheadX - H_x)² + (P_y - H_y + R_h)² = L²
  //    → P_y = H_y - R_h - sqrt(L² - (wellheadX - H_x)²)
  const T_x = horseHeadX
  const T_y = horseHeadY - horseArcRadius
  const dxB = wellheadX - T_x
  const arg = bridleLength * bridleLength - dxB * dxB
  const dY = arg > 0 ? Math.sqrt(arg) : 0
  const polishedRodY = T_y - dY
  const polishedRodX = wellheadX
  const bridleAngle = Math.atan2(dxB, dY)

  // 5) 抽油杆柱刚体
  const rodBottomY = polishedRodY - rodStringLength
  const plungerY = rodBottomY + plungerLength / 2

  // 6) 速度：用解析差分（theta 步长足够小，不会跳）
  //    这里复用一次 computeAt 拿 theta+eps 的 polishedRodY
  const dTheta = 0.002
  const kNext = computeAt(theta + dTheta, phi, mech, geo)
  // 角速度由调用方提供（这里用 1，外部乘以 ω）
  // 实际速度 = (polishedRodY_next - polishedRodY) / (dTheta) * ω
  // 我们把"位移/单位角"返回给调用方
  const dYdTheta = (kNext.polishedRodY - polishedRodY) / dTheta
  // 速度由外部再乘以 omega；这里我们把 dYdTheta 存到 plungerV 字段，
  // 同时在 polishedRodV 字段也存 dYdTheta
  // 调用方应乘以 spmToOmega(SPM)
  // 为了方便外部统一调用，我们直接存"已乘 omega"的版本
  // 但 kinematics 不该知道 omega — 让外部乘
  return {
    horseHeadY,
    horseHeadX,
    polishedRodY,
    polishedRodX,
    bridleAngle,
    plungerY,
    polishedRodV: dYdTheta,           // 单位: m/rad，外部需乘 ω
    plungerV: dYdTheta,               // 同步（柱塞 = 悬绳器 - 常数）
    crankAngle: theta,
    beamAngle: phi,
    isUpStroke: dYdTheta > 0,         // 单位角下的方向；最终方向由外部 ω 决定（ω>0）
  }
}

/** 计算指定 theta 下的 polishedRodY（用于速度差分） */
function computeAt(
  theta: number,
  prevPhi: number,
  mech: MechanismParams,
  geo: Geometry,
) {
  const { crankRadius, pitmanLength, rearArm, horseHeadArm } = mech
  const { pivotY, crankCenterY, wellheadX, horseArcRadius, bridleLength } = geo

  const pinX = rearArm
  const pinY = crankCenterY + crankRadius * Math.cos(theta)
  const pinZ = crankRadius * Math.sin(theta)

  let phi = prevPhi
  for (let i = 0; i < 12; i++) {
    const tY = pivotY + rearArm * Math.sin(phi)
    const dx = rearArm - pinX
    const dy = tY - pinY
    const dz = 0 - pinZ
    const f = dx * dx + dy * dy + dz * dz - pitmanLength * pitmanLength
    const df = 2 * dy * (rearArm * Math.cos(phi))
    if (Math.abs(df) < 1e-8) break
    const d = f / df
    phi -= d
    if (Math.abs(d) < 1e-10) break
  }

  const horseHeadX = -horseHeadArm * Math.cos(phi)
  const horseHeadY = pivotY + (-horseHeadArm) * Math.sin(phi)
  const T_x = horseHeadX
  const T_y = horseHeadY - horseArcRadius
  const dxB = wellheadX - T_x
  const arg = bridleLength * bridleLength - dxB * dxB
  const dY = arg > 0 ? Math.sqrt(arg) : 0
  const polishedRodY = T_y - dY
  return { polishedRodY, beamAngle: phi, horseHeadX, horseHeadY }
}

/** 冲次 (spm) → 角速度 ω (rad/s) */
export function spmToOmega(spm: number): number {
  return (spm * 2 * Math.PI) / 60
}
