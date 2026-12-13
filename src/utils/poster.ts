/* ==================================================================
 * 体检单分享图 · 原生 HTML5 Canvas 绘制
 *
 * 刻意不用 html2canvas：克隆 DOM 会把 Tailwind 的 layer 顺序、
 * CSS 变量与 a11y 模式一起丢干净，导出的图经常错位。
 * 这里 750×1080 全部手画，所见即所得。
 * ================================================================== */

import { yuan } from './prices'

export interface PosterData {
  persona: string
  elapsedSec: number
  extraCostCents: number
  hitCount: number
  concentration: number
  veilsRemoved: number
  stamps: string[]
  /** 全程零中招且走完了第 3 幕：红章区换成金印 */
  perfect: boolean
  generatedAt: Date
}

const W = 750
const H = 1080

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'
const MONO = '"Cascadia Mono", "JetBrains Mono", ui-monospace, monospace'

const CYAN = '#00e5ff'
const MINT = '#7dffb0'
const GOLD = '#ffcf5c'
const RED = '#ff2d55'
const INK = '#eaf6ff'

/** roundRect 在老 Safari 上不存在，手写一条路径最稳 */
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = []
  let line = ''
  for (const ch of text) {
    if (ctx.measureText(`${line}${ch}`).width > maxW && line) {
      out.push(line)
      line = ch
    } else {
      line += ch
    }
  }
  if (line) out.push(line)
  return out
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  return m > 0 ? `${m} 分 ${String(s % 60).padStart(2, '0')} 秒` : `${s} 秒`
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function drawStat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  color: string,
) {
  ctx.fillStyle = 'rgba(255,255,255,.045)'
  rr(ctx, x, y, w, h, 18)
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,229,255,.22)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = 'rgba(190,215,235,.72)'
  ctx.font = `600 20px ${FONT}`
  ctx.textAlign = 'left'
  ctx.fillText(label, x + 24, y + 42)

  ctx.fillStyle = color
  ctx.font = `800 34px ${FONT}`
  ctx.fillText(value, x + 24, y + 92)
}

export function drawReportPoster(canvas: HTMLCanvasElement, data: PosterData): void {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  /* ---------- 背景 ---------- */
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#05080f')
  bg.addColorStop(0.55, '#0a1224')
  bg.addColorStop(1, '#071018')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  const glow = ctx.createRadialGradient(W * 0.18, -60, 20, W * 0.18, -60, 620)
  glow.addColorStop(0, 'rgba(0,229,255,.20)')
  glow.addColorStop(1, 'rgba(0,229,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  const glow2 = ctx.createRadialGradient(W * 0.92, H * 0.86, 20, W * 0.92, H * 0.86, 520)
  glow2.addColorStop(0, 'rgba(255,45,85,.16)')
  glow2.addColorStop(1, 'rgba(255,45,85,0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = 'rgba(0,229,255,.05)'
  ctx.lineWidth = 1
  for (let x = 0; x <= W; x += 50) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, H)
    ctx.stroke()
  }
  for (let y = 0; y <= H; y += 50) {
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(W, y + 0.5)
    ctx.stroke()
  }

  /* ---------- 标题区 ---------- */
  ctx.textAlign = 'left'
  ctx.fillStyle = CYAN
  ctx.font = `700 20px ${MONO}`
  ctx.fillText('反暗黑模式互动实验  ·  云享健康 · 账户中心', 60, 96)

  ctx.fillStyle = INK
  ctx.font = `800 46px ${FONT}`
  ctx.fillText('同意并继续：退订大作战', 60, 156)

  ctx.fillStyle = 'rgba(190,215,235,.78)'
  ctx.font = `600 24px ${FONT}`
  ctx.fillText('我的数字抗操纵体检单', 60, 196)

  /* ---------- 称号卡 ---------- */
  ctx.fillStyle = 'rgba(255,207,92,.08)'
  rr(ctx, 60, 236, W - 120, 196, 22)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,207,92,.42)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,207,92,.75)'
  ctx.font = `700 18px ${MONO}`
  ctx.fillText('本 次 体 检 颁 给', 88, 286)

  ctx.fillStyle = GOLD
  ctx.font = `800 42px ${FONT}`
  const personaLines = wrap(ctx, data.persona, W - 176)
  personaLines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, 88, 340 + i * 50)
  })

  ctx.fillStyle = 'rgba(234,246,255,.8)'
  ctx.font = `600 22px ${FONT}`
  ctx.fillText(
    `中招 ${data.hitCount} 类暗黑模式 · 套路浓度 ${data.concentration}%`,
    88,
    personaLines.length > 1 ? 410 : 392,
  )

  /* ---------- 四项核心数据 ---------- */
  const cellW = (W - 120 - 20) / 2
  const cellH = 150
  drawStat(ctx, 60, 468, cellW, cellH, '总通关耗时', fmtTime(data.elapsedSec), MINT)
  drawStat(
    ctx,
    60 + cellW + 20,
    468,
    cellW,
    cellH,
    '若无透视镜 · 预计被默默多扣',
    `¥ ${yuan(data.extraCostCents)}`,
    RED,
  )
  drawStat(ctx, 60, 468 + cellH + 20, cellW, cellH, '亲手拆掉的拦截层', `${data.veilsRemoved} 层`, CYAN)
  drawStat(
    ctx,
    60 + cellW + 20,
    468 + cellH + 20,
    cellW,
    cellH,
    '套路浓度',
    `${data.concentration} / 100`,
    GOLD,
  )

  /* ---------- 红章清单 / 完美结局金印 ---------- */
  ctx.fillStyle = 'rgba(190,215,235,.72)'
  ctx.font = `700 20px ${FONT}`
  ctx.fillText(data.perfect ? '结局判定' : '已盖确认章的中招项', 60, 830)

  let cx = 60
  let cy = 856
  ctx.font = `600 19px ${FONT}`
  if (data.perfect) {
    /* 零中招时这一栏本来就是空的，正好留给金印 */
    ctx.fillStyle = 'rgba(255,207,92,.12)'
    rr(ctx, 60, 848, W - 120, 96, 20)
    ctx.fill()
    ctx.strokeStyle = GOLD
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = GOLD
    ctx.font = `800 30px ${FONT}`
    ctx.fillText('🏆 完美结局 · 全程零中招', 88, 892)
    ctx.fillStyle = 'rgba(234,246,255,.82)'
    ctx.font = `600 19px ${FONT}`
    ctx.fillText('九个坑一个没踩 · 纯净标准是你亲手按下的', 88, 926)
  } else if (data.stamps.length === 0) {
    ctx.fillStyle = MINT
    ctx.fillText('一项都没有 —— 反套路透视眼本人', 60, 884)
  } else {
    for (const name of data.stamps) {
      const tw = ctx.measureText(name).width
      const pw = tw + 30
      if (cx + pw > W - 60) {
        cx = 60
        cy += 52
      }
      ctx.fillStyle = 'rgba(255,45,85,.12)'
      rr(ctx, cx, cy, pw, 40, 20)
      ctx.fill()
      ctx.strokeStyle = RED
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = '#ffb3c4'
      ctx.textAlign = 'left'
      ctx.fillText(name, cx + 15, cy + 27)
      cx += pw + 12
    }
  }

  /* ---------- 金句 ---------- */
  ctx.strokeStyle = 'rgba(0,229,255,.24)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(60, 962)
  ctx.lineTo(W - 60, 962)
  ctx.stroke()

  ctx.fillStyle = INK
  ctx.font = `700 23px ${FONT}`
  ctx.fillText('对我们来说，这是几十秒的小实验；', 60, 1000)
  ctx.fillText('对长辈来说，这是他们每天打开的真实互联网。', 60, 1030)

  const d = data.generatedAt
  ctx.fillStyle = 'rgba(190,215,235,.5)'
  ctx.font = `500 16px ${MONO}`
  ctx.fillText(
    `生成于 ${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())} · 本报告只存在你的浏览器里`,
    60,
    1062,
  )

  /* 右下角署名，和时间戳同一基线；左边那行最长也就 400px，撞不上 */
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(190,215,235,.62)'
  ctx.font = `600 16px ${MONO}`
  ctx.fillText('Made by Chefeng', W - 60, 1062)
  ctx.textAlign = 'left'
}

export interface ElderDiplomaData {
  /** 练习过程中一共点到并拆穿的套路次数（仅作温和鼓励，绝不扣分） */
  trapsExplored: number
  generatedAt: Date
}

/** 暖色大字版「防坑毕业证」（750×1080），高对比浅底适合发给爸妈与家族群 */
export function drawElderDiploma(canvas: HTMLCanvasElement, data: ElderDiplomaData): void {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  /* ---------- 暖米纸底 + 双层喜庆边框 ---------- */
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#fffaf0')
  bg.addColorStop(1, '#fef3dc')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = '#c83e2b'
  ctx.lineWidth = 6
  rr(ctx, 26, 26, W - 52, H - 52, 24)
  ctx.stroke()

  ctx.strokeStyle = '#d98a1c'
  ctx.lineWidth = 2
  rr(ctx, 40, 40, W - 80, H - 80, 18)
  ctx.stroke()

  /* ---------- 顶部荣誉横标 ---------- */
  ctx.fillStyle = '#c83e2b'
  rr(ctx, 185, 76, 380, 52, 26)
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#fffaf0'
  ctx.font = `800 24px ${FONT}`
  ctx.fillText('手机防扣费 · 结业证书', W / 2, 111)

  ctx.fillStyle = '#0f172a'
  ctx.font = `900 54px ${FONT}`
  ctx.fillText('反套路防坑达人', W / 2, 206)

  ctx.fillStyle = '#475569'
  ctx.font = `700 24px ${FONT}`
  const sub =
    data.trapsExplored === 0
      ? '一次没中招，轻松识破三大常见手机扣费套路！'
      : `亲自拆穿 ${data.trapsExplored} 个隐藏套路，三大扣费坑全看明白了！`
  wrap(ctx, sub, W - 140)
    .slice(0, 2)
    .forEach((line, i) => {
      ctx.fillText(line, W / 2, 256 + i * 34)
    })

  /* ---------- 已掌握的 3 项本领 ---------- */
  ctx.textAlign = 'left'
  const skills = [
    '会先取消「偷偷打好勾」的默认扣费项',
    '认得出「假关闭 ×」和「假红包倒计时」',
    '不轻信「绕弯话」与「吓唬人」的弹窗',
  ]
  skills.forEach((item, i) => {
    const y = 336 + i * 86
    ctx.fillStyle = '#ffffff'
    rr(ctx, 74, y, W - 148, 70, 16)
    ctx.fill()
    ctx.strokeStyle = '#15803d'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = '#15803d'
    rr(ctx, 94, y + 17, 36, 36, 18)
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffffff'
    ctx.font = `900 22px ${FONT}`
    ctx.fillText('✓', 112, y + 43)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#0f172a'
    ctx.font = `800 25px ${FONT}`
    ctx.fillText(item, 146, y + 44)
  })

  /* ---------- 防扣费三句口诀卡片 ---------- */
  ctx.fillStyle = '#fff3d6'
  rr(ctx, 74, 622, W - 148, 316, 20)
  ctx.fill()
  ctx.strokeStyle = '#d97706'
  ctx.lineWidth = 2.5
  ctx.stroke()

  ctx.fillStyle = '#b45309'
  ctx.font = `900 28px ${FONT}`
  ctx.fillText('防扣费三句口诀（转给家人一起记）', 102, 674)

  const tips = [
    '1. 先关自动续费，再点任何「免费领」。',
    '2. 看到帮您勾好的框，先把勾点掉。',
    '3. 看到「仅剩几秒」催促，直接退出！',
  ]
  tips.forEach((tip, i) => {
    const y = 736 + i * 64
    ctx.fillStyle = '#0f172a'
    ctx.font = `800 26px ${FONT}`
    ctx.fillText(tip, 102, y)
  })

  /* ---------- 底部盖章与日期 ---------- */
  const d = data.generatedAt
  ctx.fillStyle = '#64748b'
  ctx.font = `600 18px ${FONT}`
  ctx.fillText(
    `颁发日期：${d.getFullYear()} 年 ${pad2(d.getMonth() + 1)} 月 ${pad2(d.getDate())} 日 · 同意并继续：退订大作战（长辈版）`,
    74,
    994,
  )

  ctx.fillStyle = '#94a3b8'
  ctx.font = `600 16px ${FONT}`
  ctx.fillText('纯手机本地绘制 · 不上传任何个人信息 · 放心转发家族群', 74, 1022)
}

/** 导出 PNG Data URL：在手机浏览器长按保存场景下比 blob: URL 更稳定。 */
export function posterToDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png')
}

/** 画完直接触发浏览器下载，返回同一张图的 object URL 供页面预览 */
export function posterToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('canvas.toBlob 返回空'))
        return
      }
      resolve(URL.createObjectURL(blob))
    }, 'image/png')
  })
}

export function downloadObjectUrl(url: string, filename: string): void {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
