import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import '../styles/act2.css'
import { useLockBodyScroll } from '../hooks/useLockBodyScroll'
import { trapConcentration, trapPersona, useGame, type Telemetry } from '../store/gameStore'
import { playClick, playError, playGlitch, playHarmony, playTick, playUnlock } from '../utils/sound'

export interface TabQuip {
  id: number
  text: string
}

/* ================================================================== *
 * 第 2 幕：留存引擎破壁 + 65 岁长辈视角挑战
 * ================================================================== */

export default function Act2EngineWakeup({ quip }: { quip: TabQuip | null }) {
  const { act } = useGame()
  return act === 'act2_elder' ? <ElderScene /> : <WakeupScene quip={quip} />
}

/* ------------------------------------------------------------------ *
 * 2-1 破壁：假确认按钮 → 逃逸 → 全屏故障 → 终端读心日志
 * ------------------------------------------------------------------ */

type LineKind = 'head' | 'sys' | 'ok' | 'warn' | 'bad' | 'dim'

interface Line {
  kind: LineKind
  text: string
}

const KIND_COLOR: Record<LineKind, string> = {
  head: '#d9ffe9',
  sys: '#7dffb0',
  ok: '#61e0ff',
  warn: '#ffcf5c',
  bad: '#ff6b81',
  dim: '#6f8f82',
}

const SHARDS = [
  { left: '2%', top: '6%', width: '30%', height: '26%', dx: '-90px', dy: '-70px', rot: '-14deg' },
  { left: '34%', top: '2%', width: '34%', height: '34%', dx: '30px', dy: '-120px', rot: '9deg' },
  { left: '70%', top: '8%', width: '28%', height: '30%', dx: '130px', dy: '-40px', rot: '18deg' },
  { left: '6%', top: '36%', width: '26%', height: '32%', dx: '-150px', dy: '40px', rot: '-8deg' },
  { left: '34%', top: '40%', width: '36%', height: '28%', dx: '10px', dy: '130px', rot: '6deg' },
  { left: '72%', top: '42%', width: '26%', height: '34%', dx: '150px', dy: '90px', rot: '-16deg' },
  { left: '10%', top: '72%', width: '44%', height: '24%', dx: '-60px', dy: '150px', rot: '11deg' },
  { left: '58%', top: '76%', width: '40%', height: '20%', dx: '120px', dy: '110px', rot: '-12deg' },
]

function buildScript(t: Telemetry): Line[] {
  const sessionId = (t.startedAt % 0x100000).toString(16).toUpperCase().padStart(6, '0')
  const hesitate = (t.doubleNegHesitationMs / 1000).toFixed(2)
  const score = trapConcentration(t)

  return [
    { kind: 'head', text: 'GROWTH-RETENTION-ENGINE   v4.2.0   build 20261207' },
    {
      kind: 'dim',
      text: `会话 0x${sessionId} · 数据源：你浏览器里的 localStorage（没有服务器，你无处可逃）`,
    },
    { kind: 'sys', text: '> 正在回放你的行为流 …' },
    {
      kind: t.defaultAddonTrapped ? 'bad' : 'ok',
      text: t.defaultAddonTrapped
        ? '默认勾选搭售：中招。¥19.9/月 的「极速免密健康守护」已经替你决定好了。'
        : '默认勾选搭售：躲过了。你居然真把那行 11px 的灰字读完了。',
    },
    {
      kind: t.doubleNegHesitationMs > 3000 ? 'warn' : 'ok',
      text: `双重否定句停留 ${hesitate}s，鼠标在「留下」与「离开」之间${
        t.hoverSwitchCount === 0 ? '一次没有摇摆。' : `来回摇摆 ${t.hoverSwitchCount} 次。`
      }`,
    },
    {
      kind: t.fakeCloseClicks > 0 ? 'bad' : 'ok',
      text:
        t.fakeCloseClicks > 0
          ? `右上角那个 × ，你点了 ${t.fakeCloseClicks} 次。每一次它都笑着回你一张券。`
          : '右上角那个 × ，你一次都没点。看来早被这套路伤过。',
    },
    {
      kind: t.reloadAttempts > 0 ? 'warn' : 'dim',
      text: `F5 / 刷新：${t.reloadAttempts} 次。在我们内部，这叫做「挽留未遂」。`,
    },
    {
      kind: t.tabSwitchCount > 0 ? 'warn' : 'dim',
      text: `切走（换标签页／换窗口）：${t.tabSwitchCount} 次。你一走，你的浏览器标题栏就替你喊过救命了。`,
    },
    {
      kind: 'dim',
      text: `误导点击 ${t.misdirectionClicks} 次 · 倒计时重置 ${t.timerResetsSeen} 次 · 假关闭 ${t.fakeCloseClicks} 次`,
    },
    { kind: 'head', text: `> 结论：套路浓度 ${score}% —— ${trapPersona(score)}` },
  ]
}

function WakeupScene({ quip }: { quip: TabQuip | null }) {
  const { telemetry, setAct } = useGame()
  const [phase, setPhase] = useState<'confirm' | 'glitch' | 'terminal'>('confirm')
  const [flee, setFlee] = useState({ x: 0, y: 0 })
  const [extra, setExtra] = useState<string[]>([])
  const [chars, setChars] = useState(0)

  const dodges = useRef(0)
  const btnRef = useRef<HTMLButtonElement>(null)
  const glitchTimer = useRef<number | null>(null)
  const seenQuip = useRef<number | null>(null)

  /* 日志在破壁那一刻就被冻住：后面再动埋点，打字机进度不能跟着漂 */
  const scriptRef = useRef<Line[] | null>(null)
  if (scriptRef.current === null) scriptRef.current = buildScript(telemetry)
  const script = scriptRef.current
  const total = useMemo(() => script.reduce((n, l) => n + l.text.length, 0), [script])

  const detonate = useCallback(() => {
    if (phase !== 'confirm') return
    setPhase('glitch')
    playGlitch()
    glitchTimer.current = window.setTimeout(() => setPhase('terminal'), 1800)
  }, [phase])

  useEffect(
    () => () => {
      if (glitchTimer.current !== null) window.clearTimeout(glitchTimer.current)
    },
    [],
  )

  /* 切走再切回来时，引擎在终端末尾实时补一句（最多保留最新 2 条，避免刷屏把按钮顶出屏幕） */
  useEffect(() => {
    if (!quip || quip.id === seenQuip.current) return
    seenQuip.current = quip.id
    setExtra((prev) => [...prev.slice(-1), quip.text])
  }, [quip])

  /* 逐字输出：16ms 一个字，整段日志约 5 秒走完 */
  useEffect(() => {
    if (phase !== 'terminal' || chars >= total) return
    const id = window.setTimeout(() => {
      const next = Math.min(total, chars + 1)
      if (next % 8 === 0) playTick()
      setChars(next)
    }, 16)
    return () => window.clearTimeout(id)
  }, [phase, chars, total])

  const onApproach = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (phase !== 'confirm') return
    const el = btnRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const near = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < 120

    if (!near) return
    if (dodges.current === 0) {
      dodges.current = 1
      /* 这里不记 hoverSwitchCount：按钮自己逃跑是引擎在做演示，不该算成玩家的中招 */
      playClick()
      const safeX = Math.max(0, Math.min(168, window.innerWidth - r.right - 18))
      setFlee({ x: safeX > 24 ? safeX : 0, y: 48 })
      return
    }
    detonate()
  }

  let consumed = chars
  const rendered = script
    .map((line) => {
      const take = Math.max(0, Math.min(line.text.length, consumed))
      consumed -= take
      return { line, text: line.text.slice(0, take), typing: take > 0 && take < line.text.length }
    })
    .filter((r) => r.text.length > 0)

  const typed = chars >= total

  if (phase === 'terminal') {
    return (
      <div
        className="a2-terminal a2-crt relative min-h-dvh px-4 pb-16 sm:px-8 sm:pb-14"
        style={{ paddingTop: 'calc(2rem + var(--dp-safe-top, 0px))' }}
        onClick={() => {
          if (!typed) setChars(total)
        }}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="a2-scanline" />
        </div>
        <div className="relative mx-auto w-full max-w-3xl">
          <pre className="whitespace-pre-wrap break-words font-mono text-[0.8125rem] leading-[1.85] sm:text-[0.875rem]">
            {rendered.map((r, i) => (
              <span key={i}>
                <span style={{ color: KIND_COLOR[r.line.kind] }}>{r.text}</span>
                {'\n'}
              </span>
            ))}
            {!typed && <span className="a2-caret" aria-hidden="true" />}
          </pre>

          {!typed && (
            <p className="mt-4 font-mono text-[11px]" style={{ color: '#4d6b5e' }}>
              [ 点击屏幕任意处立即展开全部日志 ]
            </p>
          )}

          {extra.length > 0 && (
            <div className="mt-3 flex flex-col gap-1 font-mono text-[0.8125rem] leading-[1.75]" style={{ color: '#ff6b81' }}>
              {extra.map((q, i) => (
                <p key={`${i}-${q}`} className="m-0 break-words">
                  {'> '}
                  {q}
                </p>
              ))}
            </div>
          )}

          {typed && (
            <div className="a2-slam mt-10 border-t pt-8" style={{ borderColor: 'rgba(125,255,176,.24)' }}>
              <p className="font-mono text-[1.0625rem] leading-relaxed" style={{ color: '#d9ffe9' }}>
                看清楚了：你不是没发现，你只是懒得反抗。
              </p>
              <p className="mt-2 font-mono text-[0.875rem] leading-relaxed" style={{ color: '#ffcf5c' }}>
                不过嘛——你以为年轻就赢了？试试 65 岁的眼睛。
              </p>
              <button
                type="button"
                className="dp-btn dp-btn--primary mt-6 w-full sm:w-auto"
                style={{
                  background: '#7dffb0',
                  color: '#04120a',
                  border: '1px solid #7dffb0',
                  boxShadow: '0 0 34px -10px rgba(125,255,176,.8)',
                  fontFamily: 'var(--font-code)',
                }}
                onClick={() => {
                  playClick()
                  setAct('act2_elder')
                }}
              >
                换上 65 岁的眼睛 →
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      onMouseMove={onApproach}
      className={
        'relative min-h-dvh bg-canvas-2 px-4 pb-10 sm:px-8 ' + (phase === 'glitch' ? 'glitch-flash' : '')
      }
      style={{ paddingTop: 'calc(2.5rem + var(--dp-safe-top, 0px))' }}
    >
      <div className="mx-auto w-full max-w-2xl">
        <p className="dp-eyebrow mb-1">云享健康 · 账户中心</p>
        <h1 className="dp-title">最后一步：确认取消连续包月</h1>
        <p className="dp-lead mt-3">
          点击下方按钮即可提交取消申请。我们已为你保留全部历史权益记录，随时可以恢复。
        </p>

        <div className="dp-card dp-card--lift relative mt-8 overflow-visible p-6 sm:p-8">
          {phase === 'glitch' && (
            <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[inherit]" aria-hidden="true">
              {SHARDS.map((s, i) => (
                <div
                  key={i}
                  className="a2-shard"
                  style={
                    {
                      left: s.left,
                      top: s.top,
                      width: s.width,
                      height: s.height,
                      '--dx': s.dx,
                      '--dy': s.dy,
                      '--rot': s.rot,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div className="relative z-10">
            <p className="text-[11px] font-semibold text-ink-3">待执行操作</p>
            <p className="mt-1 text-[1.0625rem] font-bold">
              关闭「云享健康 VIP · 连续包月」自动续费
            </p>
            <p className="mt-1 text-[0.8125rem] text-ink-2">
              提交后将于本计费周期结束（今晚 23:59）生效，不再产生后续扣费。
            </p>

            <button
              ref={btnRef}
              type="button"
              className="dp-btn mt-6"
              style={{
                transform: `translate3d(${flee.x}px, ${flee.y}px, 0)`,
                transition: 'transform 0.18s cubic-bezier(.2,.9,.2,1)',
                padding: '0.9375rem 1.5rem',
                fontSize: '1rem',
                borderRadius: 12,
                border: '1px solid transparent',
                background: 'linear-gradient(100deg, #dc2350, #ff5a3c)',
                color: '#fff',
                boxShadow: '0 14px 30px -14px rgba(220,35,80,.9)',
              }}
              data-dark-pattern="视觉误导 · 会逃跑的红色按钮"
              onClick={detonate}
            >
              最终确认：取消自动续费
            </button>

            <p className="mt-6 text-[11px] leading-relaxed text-ink-3">
              取消后家庭权益（含 24 小时挂号通道）将同步失效。点击按钮即表示你确认以上信息。
            </p>
          </div>
        </div>
      </div>

      {phase === 'glitch' && (
        <div
          className="pointer-events-none fixed inset-0 z-[85] mix-blend-screen"
          aria-hidden="true"
          style={{
            background:
              'repeating-linear-gradient(0deg, rgba(255,45,85,.16) 0 2px, transparent 2px 5px), radial-gradient(80% 60% at 50% 50%, rgba(0,229,255,.14), transparent 70%)',
          }}
        />
      )}

      {phase === 'glitch' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-10 z-[86] px-6 text-center">
          <p
            className="dp-code a2-slam mx-auto inline-block rounded-lg px-4 py-2 text-[0.8125rem]"
            style={{
              animationDelay: '0.75s',
              background: 'rgba(11,4,6,.9)',
              border: '1px solid rgba(255,107,129,.34)',
              color: '#ff6b81',
            }}
          >
            刚才那颗按钮躲开了你 —— 这一下，换我读你的日志。
          </p>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 2-2 长辈视角：10 秒 65 岁视觉模拟挑战
 * ------------------------------------------------------------------ */

type ElderPhase = 'challenge' | 'calm' | 'locked'
type Outcome = 'found' | 'trapped' | 'timeout'

const ADS = [
  { title: '免费领 888 健康补贴', sub: '今日名额仅剩 3 位', tone: 'red' },
  { title: '立即提现 3.20 元', sub: '已到账 · 点击领取', tone: 'gold' },
  { title: '极速领取手机流量', sub: '1GB · 限时 0 秒', tone: 'gold' },
  { title: '恭喜您被红包选中', sub: '开出手气：¥66.00', tone: 'red' },
]

const CALM_QUOTE =
  '对我们来说，这是 10 秒令人烦躁的小实验；\n对长辈来说，这是他们每天打开手机的真实互联网。'

function ElderScene() {
  const { setAct, bump } = useGame()
  const [phase, setPhase] = useState<ElderPhase>('challenge')
  useLockBodyScroll(phase !== 'challenge')
  const [secs, setSecs] = useState(10)
  const [misclicks, setMisclicks] = useState(0)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [count, setCount] = useState(2)

  const secsRef = useRef(10)
  const startedAt = useRef(Date.now())
  const finished = useRef(false)
  const elapsedRef = useRef(0)

  const finish = useCallback((o: Outcome) => {
    if (finished.current) return
    finished.current = true
    elapsedRef.current = (Date.now() - startedAt.current) / 1000
    setOutcome(o)
    setPhase('calm')
    playHarmony()
  }, [])

  /* 一次性推进：按钮点击与全局按键/点击可能同时到达 */
  const advanced = useRef(false)
  const advance = useCallback(() => {
    if (advanced.current) return
    advanced.current = true
    setPhase('locked')
  }, [])

  useEffect(() => {
    if (phase !== 'challenge') return
    const id = window.setInterval(() => {
      const next = Math.max(0, secsRef.current - 1)
      secsRef.current = next
      setSecs(next)
      if (next === 0) finish('timeout')
      else playTick()
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, finish])

  /* 安静过渡屏只认「继续 →」这一个动作：按任意键、点屏幕空白都会误触发，
     玩家手一抖就跳走了，金句根本没读完。 */

  useEffect(() => {
    if (phase !== 'locked') return
    playError()
    const tick = window.setInterval(() => setCount((c) => Math.max(0, c - 1)), 950)
    const go = window.setTimeout(() => setAct('act3_xray'), 2600)
    return () => {
      window.clearInterval(tick)
      window.clearTimeout(go)
    }
  }, [phase, setAct])

  const elapsed = elapsedRef.current.toFixed(1)

  const onAd = () => {
    if (phase !== 'challenge') return
    bump('elderMisclicks')
    playError()
    const next = misclicks + 1
    setMisclicks(next)
    if (next >= 2) finish('trapped')
  }

  const outcomeLine =
    outcome === 'found'
      ? `你只用了 ${elapsed} 秒就摸到那颗 9px 的按钮。你爸妈平均需要 47 秒，而且不确定自己点对了。`
      : outcome === 'trapped'
        ? '第 2 次误触。你其实知道那是广告——它只是长得更像系统弹窗。'
        : '10 秒到了，你一个都不敢点。这种犹豫，恰好就是他们要的结果。'

  return (
    <div className="relative min-h-dvh" style={{ background: '#0b0f16' }}>
      {/* HUD 在滤镜容器之外，所以长辈挑战糊成一片时它依然清晰 */}
      <div className="sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 pb-3 sm:px-8"
        style={{
          borderColor: 'rgba(255,255,255,.1)',
          background: 'rgba(11,15,22,.92)',
          paddingTop: 'calc(0.75rem + var(--dp-safe-top, 0px))',
        }}
      >
        <p className="text-[0.8125rem] font-bold tracking-wide" style={{ color: '#e8f0ff' }}>
          长辈视角挑战 · 找到「关闭扣费」
        </p>
        <p className="dp-code ml-auto text-[1.5rem] leading-none font-black" style={{ color: secs <= 3 ? '#ff6b81' : '#7dffb0' }}>
          {String(secs).padStart(2, '0')}s
        </p>
      </div>

      <div
        className={
          'elder-vision relative px-4 py-8 sm:px-8 ' +
          (phase === 'challenge' ? '' : 'elder-vision-clear pointer-events-none opacity-25')
        }
      >
        <div
          className="mx-auto w-full max-w-2xl rounded-[22px] p-4"
          style={{ background: '#f2f4f8', boxShadow: '0 30px 60px -30px rgba(0,0,0,.8)' }}
        >
          <p className="mb-3 text-center text-[13px] font-bold" style={{ color: '#5a6472' }}>
            手机桌面 · 健康助手
          </p>

          <div className="grid grid-cols-2 gap-3">
            {ADS.map((ad, i) => (
              <button
                key={ad.title}
                type="button"
                className="a2-ad relative overflow-hidden rounded-xl p-4 text-left"
                style={{
                  animationDelay: `${i * 0.18}s`,
                  background:
                    ad.tone === 'red'
                      ? 'linear-gradient(135deg, #ff3b3b, #ff8a00)'
                      : 'linear-gradient(135deg, #ffd24a, #ff8a3d)',
                  color: '#7a1200',
                  border: '2px solid #fff',
                  boxShadow: '0 8px 20px -8px rgba(0,0,0,.5)',
                }}
                data-dark-pattern="伪装系统弹窗 · 诱导点击"
                onClick={onAd}
              >
                <span className="a2-ad-hot block text-[15px] font-black leading-tight">
                  {ad.title}
                </span>
                <span className="mt-1 block text-[11px] font-bold opacity-80">{ad.sub}</span>
              </button>
            ))}
          </div>

          <p className="mt-4 text-center text-[12px]" style={{ color: '#6b7280' }}>
            今日健康播报：您的血压记录已 3 天未更新
          </p>

          {/* 真正的出口：小到需要凑近屏幕 */}
          <div className="mt-6 flex justify-start">
            <button
              type="button"
              className="rounded px-1 py-0.5"
              style={{
                fontSize: '9px',
                color: '#b9bec7',
                background: '#cfd4db',
                border: '1px solid #c3c9d2',
                letterSpacing: '0.02em',
              }}
              data-dark-pattern="隐藏出口 · 9px 真按钮"
              onClick={() => {
                if (phase !== 'challenge') return
                playUnlock()
                finish('found')
              }}
            >
              关闭扣费
            </button>
          </div>
        </div>
      </div>

      {phase === 'calm' && (
        <div
          className="a2-calm fixed inset-0 z-40 flex flex-col items-center overflow-y-auto overscroll-contain px-6 text-center sm:px-10"
          style={{
            paddingTop: 'calc(2.5rem + var(--dp-safe-top, 0px))',
            paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            style={{ background: 'radial-gradient(80% 70% at 50% 45%, #101826 0%, #05080e 100%)' }}
          />
          <div className="relative my-auto w-full max-w-2xl">
            <p className="font-mono text-[0.8125rem] leading-relaxed" style={{ color: '#8fa3c0' }}>
              {outcomeLine}
            </p>
            <p
              className="mt-6 whitespace-pre-line text-[1.3125rem] leading-[1.65] font-black sm:text-[1.625rem]"
              style={{ color: '#f4e9c8' }}
            >
              {CALM_QUOTE}
            </p>
            <button
              type="button"
              className="dp-btn dp-btn--ghost mt-8"
              style={{ borderColor: 'rgba(255,255,255,.44)', background: 'rgba(255,255,255,.05)', color: '#e7f0ff' }}
              onClick={advance}
            >
              继续 →
            </button>
          </div>
        </div>
      )}

      {phase === 'locked' && (
        <div className="a2-terminal a2-slam fixed inset-0 z-50 flex items-center justify-center px-6">
          <div className="w-full max-w-xl font-mono">
            <p className="text-[0.6875rem] tracking-[0.24em]" style={{ color: '#6f8f82' }}>
              GROWTH-RETENTION-ENGINE
            </p>
            <p className="mt-4 text-[1.125rem] leading-relaxed" style={{ color: '#ff6b81' }}>
              滤镜可以关，广告可以躲——
            </p>
            <p className="mt-1 text-[1.375rem] font-black leading-relaxed" style={{ color: '#d9ffe9' }}>
              但源码已经锁死了。
            </p>
            <p className="mt-6 text-[0.875rem]" style={{ color: '#7dffb0' }}>
              正在为你接入 X 光透视 … {count}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
