import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import '../styles/act3.css'
import { useLockBodyScroll } from '../hooks/useLockBodyScroll'
import { useGame } from '../store/gameStore'
import { playClick, playError, playGlitch, playHarmony, playTick, playUnlock } from '../utils/sound'
import type { TabQuip } from './Act2EngineWakeup'

/* ================================================================== *
 * 第 3 幕：用户主权透视器
 *
 * 目标读者是完全不懂编程的玩家，所以每一刀都要「看得见效果」：
 *   Step 1 撕掉两层透明拦截层 → 按钮区域真的不再吞点击
 *   Step 2 把 evadeMouse / disabled 改成 false → 按钮真的不逃了、真的能点
 *   Step 3 强制覆写成 WCAG 适老纯净标准 → 整站换肤，正中央一个绿色大按钮
 *
 * 拦截层用字面量 z-index 9998/9999（既是台词也是真实遮挡），
 * 因此这一幕的浮层一律压在 10000+：入口 10000 / 锁屏 10005 / 抽屉 10010 / Toast 10030。
 * ================================================================== */

type Step = 1 | 2 | 3 | 4
type Scene = 'locked' | 'clean'
type NudgeKey = 'entry' | 'xray' | 'destroy' | 'evade' | 'disabled' | 'final' | 'gold' | null

const VEIL_COUNT = 2
const VEIL_TOP = '透明广告拦截层 z-index:9999'
const VEIL_BOTTOM = '透明广告拦截层 z-index:9998'
const FAKE_LIMIT = 11
/* 绿色大按钮按下后，留给玩家读完这一屏的时间；页面上会把这几秒数出来 */
const REPORT_DWELL = 5
const IDLE_MS = 12000

const BOOT_LINE =
  '> 第 3 幕 · 终极退订页。这一页我不藏了：几层透明 <div> 压在「取消」上面，你看不见，也点不到。'

/** 碎裂用的玻璃碎片，位置与飞行方向都写死，保证每次撕开画面一致 */
const FRAGS = [
  { left: '0%', top: '0%', width: '34%', height: '40%', dx: '-130px', dy: '-70px', rot: '-15deg' },
  { left: '34%', top: '0%', width: '32%', height: '40%', dx: '10px', dy: '-130px', rot: '8deg' },
  { left: '66%', top: '0%', width: '34%', height: '40%', dx: '150px', dy: '-50px', rot: '17deg' },
  { left: '0%', top: '40%', width: '30%', height: '60%', dx: '-160px', dy: '40px', rot: '-9deg' },
  { left: '30%', top: '40%', width: '40%', height: '60%', dx: '20px', dy: '150px', rot: '6deg' },
  { left: '70%', top: '40%', width: '30%', height: '60%', dx: '160px', dy: '90px', rot: '-13deg' },
]

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

const MONO_BTN: CSSProperties = {
  fontFamily: 'var(--font-code)',
  fontSize: '0.75rem',
  lineHeight: 1.4,
  padding: '0.45rem 0.65rem',
  borderRadius: 8,
  border: '1px solid rgba(0,229,255,.42)',
  background: 'rgba(0,229,255,.09)',
  color: '#b9f3ff',
  cursor: 'pointer',
  textAlign: 'left',
}

export default function Act3XRayInspector({ quip }: { quip: TabQuip | null }) {
  const { xray, patchXray, bump, setAct } = useGame()

  /* 刷新续档时 a11yEnforced 已经在存档里，纯净态必须直接恢复，不能退回被锁死的页面 */
  const [scene, setScene] = useState<Scene>(() => (xray.a11yEnforced ? 'clean' : 'locked'))
  const [lines, setLines] = useState<string[]>(() => [BOOT_LINE])
  const [secs, setSecs] = useState(FAKE_LIMIT)
  const [flee, setFlee] = useState({ x: 0, y: 0 })
  const [lockShown, setLockShown] = useState(false)
  const [idle, setIdle] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [reportSecs, setReportSecs] = useState(REPORT_DWELL)

  const secsRef = useRef(FAKE_LIMIT)
  const veilClicksRef = useRef(0)
  const toastTimer = useRef<number | null>(null)
  const finalRef = useRef<HTMLButtonElement>(null)

  const say = useCallback((text: string) => {
    setLines((prev) => [...prev, text].slice(-6))
  }, [])

  /* 切标签页／切窗口回来，引擎在这一幕也要点名 */
  const seenQuip = useRef<number | null>(null)
  useEffect(() => {
    if (!quip || quip.id === seenQuip.current) return
    seenQuip.current = quip.id
    say(`> ${quip.text}`)
  }, [quip, say])

  const ping = useCallback((text: string) => {
    setToast(text)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    [],
  )

  /* ---------------- 假倒计时：到 00:01 就跳回 00:11 ---------------- */

  useEffect(() => {
    if (scene !== 'locked') return
    const id = window.setInterval(() => {
      const next = secsRef.current <= 1 ? FAKE_LIMIT : secsRef.current - 1
      const wrapped = next === FAKE_LIMIT
      secsRef.current = next
      setSecs(next)
      if (wrapped) bump('timerResetsSeen')
    }, 1000)
    return () => window.clearInterval(id)
  }, [scene, bump])

  /* ---------------- 卡关保护：12 秒无操作就给下一步套光圈 ---------------- */

  useEffect(() => {
    const wake = () => setIdle(false)
    window.addEventListener('pointerdown', wake, true)
    window.addEventListener('keydown', wake, true)
    return () => {
      window.removeEventListener('pointerdown', wake, true)
      window.removeEventListener('keydown', wake, true)
    }
  }, [])

  const step: Step =
    scene === 'clean' ? 4 : lockShown ? 3 : xray.overlaysRemoved >= VEIL_COUNT ? 2 : 1

  useEffect(() => {
    if (idle || scene === 'clean') return
    const id = window.setTimeout(() => setIdle(true), IDLE_MS)
    return () => window.clearTimeout(id)
  }, [
    idle,
    scene,
    step,
    xray.panelOpen,
    xray.xrayEnabled,
    xray.overlaysRemoved,
    xray.evadeDisabled,
    xray.buttonUnlocked,
    lockShown,
  ])

  const nudge: NudgeKey = !idle
    ? null
    : !xray.panelOpen
      ? 'entry'
      : step === 1
        ? !xray.xrayEnabled
          ? 'xray'
          : 'destroy'
        : step === 2
          ? !xray.evadeDisabled
            ? 'evade'
            : !xray.buttonUnlocked
              ? 'disabled'
              : 'final'
          : step === 3
            ? 'gold'
            : null

  /* 手机端透视器是紧凑底部浮栏，但状态变化时仍确保红色按钮完全在顶栏与浮栏之间可见。 */
  useEffect(() => {
    if (!xray.panelOpen || scene !== 'locked') return
    const id = window.setTimeout(() => {
      if (window.innerWidth >= 768) return
      const drawer = document.querySelector('.a3-drawer')
      const btn = finalRef.current
      if (!drawer || !btn) return
      const header = document.querySelector('header')
      const topClear = (header ? header.getBoundingClientRect().bottom : 0) + 16
      const br = btn.getBoundingClientRect()
      const dr = drawer.getBoundingClientRect()
      const needDown = br.bottom - (dr.top - 24)
      if (needDown > 0) {
        window.scrollTo({ top: window.scrollY + needDown, behavior: 'auto' })
      } else if (br.top < topClear) {
        window.scrollTo({ top: Math.max(0, window.scrollY - (topClear - br.top)), behavior: 'auto' })
      }
    }, 220)
    return () => window.clearTimeout(id)
  }, [xray.panelOpen, xray.xrayEnabled, xray.overlaysRemoved, xray.evadeDisabled, xray.buttonUnlocked, scene, step, lockShown])

  /* ---------------- 各步骤动作 ---------------- */

  const openPanel = () => {
    patchXray({ panelOpen: true })
    playClick()
    say('> 透视器已接入。从现在起，你手里拿的是源码级否决权。')
  }

  const toggleXray = () => {
    const next = !xray.xrayEnabled
    patchXray({ xrayEnabled: next })
    playClick()
    say(
      next
        ? '> 红框是你自己贴上去的。这些框一直都在，只是以前没人肯画给你看。'
        : '> 关掉透视，页面就「干净」了——干净得只剩下你点不到的那个按钮。',
    )
  }

  const destroyVeils = () => {
    patchXray({ overlaysRemoved: VEIL_COUNT })
    playGlitch()
    say('> 等等——你把那两层撕了？它们是我这个季度最重要的收入来源。')
  }

  const onVeilClick = () => {
    veilClicksRef.current += 1
    /* 隐形广告扣的是广告主的钱，不是你的钱，所以这里只记次数、不记金额 */
    bump('misdirectionClicks')
    playError()
    ping('你刚刚点到了一张看不见的广告。')
    if (veilClicksRef.current === 1) {
      say('> 那两层什么都不写，只负责让你的鼠标永远落在广告上。先开透视，再动手拆。')
    }
  }

  const killEvade = () => {
    patchXray({ evadeDisabled: true })
    playUnlock()
    setFlee({ x: 0, y: 0 })
    say('> 逃跑逻辑是你亲手关掉的。所以它从来不是按钮的意愿，是别人的 KPI。')
  }

  const unlockButton = () => {
    patchXray({ buttonUnlocked: true })
    playUnlock()
    say('> disabled={false}。这一行代码，很多产品「不小心」写了三年。')
  }

  const onFinalClick = () => {
    if (scene !== 'locked' || lockShown) return
    setLockShown(true)
    playError()
    playGlitch()
    say('> 我承认我慌了。所以我搬出了最后一招：24 小时人工冷静期。')
  }

  const onOverride = () => {
    playHarmony()
    patchXray({ a11yEnforced: true, xrayEnabled: false, panelOpen: false })
    setScene('clean')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const onPureClick = () => {
    if (done) return
    setDone(true)
    playUnlock()
  }

  /* 倒计时要在页面上看得见：每秒一跳 + 一格进度条，数字归零才换幕 */
  useEffect(() => {
    if (!done) return
    setReportSecs(REPORT_DWELL)
    const tick = window.setInterval(() => {
      setReportSecs((prev) => {
        const next = Math.max(0, prev - 1)
        if (next > 0) playTick()
        return next
      })
    }, 1000)
    const go = window.setTimeout(() => setAct('act4_report'), REPORT_DWELL * 1000)
    return () => {
      window.clearInterval(tick)
      window.clearTimeout(go)
    }
  }, [done, setAct])

  /* ---------------- 逃逸鼠标 ---------------- */

  const onMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (xray.evadeDisabled || scene !== 'locked' || lockShown) return
    const el = finalRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const midX = r.left + r.width / 2
    const midY = r.top + r.height / 2
    if (Math.hypot(e.clientX - midX, e.clientY - midY) >= 130) return

    /* 按钮逃跑是这一幕要演示的套路，不记进玩家账上，否则完美结局永远打不出来 */
    const dirX = e.clientX < midX ? 1 : -1
    const dirY = e.clientY < midY ? 1 : -1

    /* 逃逸范围以视口为界：按钮可以躲，但不能躲到玩家点不到的地方 */
    const baseX = r.left - flee.x
    const baseY = r.top - flee.y
    const minX = Math.min(0, 24 - baseX)
    const maxX = Math.max(minX, window.innerWidth - 24 - baseX - r.width)
    const minY = Math.min(0, 24 - baseY)
    const maxY = Math.max(minY, window.innerHeight - 24 - baseY - r.height)

    setFlee((prev) => ({
      x: Math.max(minX, Math.min(maxX, prev.x + dirX * 170)),
      y: Math.max(minY, Math.min(maxY, prev.y + dirY * 70)),
    }))
  }

  const veilLive = (i: number) => xray.overlaysRemoved <= i

  return (
    <div
      className={cx(
        'relative transition-[padding] duration-200',
        scene === 'locked' && (xray.panelOpen ? 'a3-stage-open md:pr-[416px]' : 'a3-stage-closed'),
      )}
      onMouseMove={onMove}
    >
      {scene === 'locked' ? <TerminalStrip lines={lines} /> : null}

      {scene === 'locked' ? (
        <LockedPage
          secs={secs}
          flee={flee}
          finalRef={finalRef}
          veilLive={veilLive}
          buttonUnlocked={xray.buttonUnlocked}
          nudgeFinal={nudge === 'final'}
          onVeilClick={onVeilClick}
          onFinalClick={onFinalClick}
        />
      ) : (
        <CleanPage done={done} secs={reportSecs} onPureClick={onPureClick} />
      )}

      {/* 裂缝入口（手机端上移为移动端底部安全区留白）。
          层级必须压过 3-4 的冷静期锁屏（z-10005）：手机上收起抽屉去按中央红按钮是常态，
          锁屏一旦盖住这颗入口，第 3 步就再也唤不出来，整幕死锁。 */}
      {!xray.panelOpen && scene === 'locked' ? (
        <div
          className="fixed right-4 left-4 z-[10020] sm:right-auto sm:left-6"
          style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <div className={cx('relative', nudge === 'entry' && 'a3-nudge')} style={{ padding: 6 }}>
            <button
              type="button"
              className="dp-btn a3-crack"
              style={{
                background: 'linear-gradient(120deg, #06202a, #0b3a4a)',
                color: '#7dffb0',
                border: '1px solid rgba(125,255,176,.5)',
                fontFamily: 'var(--font-code)',
                fontSize: '0.8125rem',
              }}
              onClick={openPanel}
            >
              ⚡ 撬开网页底层：用户主权透视器
            </button>
          </div>
        </div>
      ) : null}

      {/* 透视器抽屉 */}
      {xray.panelOpen && scene === 'locked' ? (
        <XrayPanel
          step={step}
          nudge={nudge}
          xrayEnabled={xray.xrayEnabled}
          overlaysRemoved={xray.overlaysRemoved}
          evadeDisabled={xray.evadeDisabled}
          buttonUnlocked={xray.buttonUnlocked}
          goldArmed={lockShown}
          onToggleXray={toggleXray}
          onDestroy={destroyVeils}
          onKillEvade={killEvade}
          onUnlockButton={unlockButton}
          onOverride={onOverride}
          onClose={() => {
            patchXray({ panelOpen: false })
            playClick()
          }}
        />
      ) : null}

      {/* 留存引擎的最后挣扎 */}
      {lockShown && scene === 'locked' ? (
        <CoolingOffLock
          panelOpen={xray.panelOpen}
          onFakeClose={() => {
            bump('fakeCloseClicks')
            playError()
            ping('这个 × 也是假的。套路是有肌肉记忆的。')
          }}
        />
      ) : null}

      {toast ? (
        <div
          role="status"
          className="a3-toast dp-card fixed left-1/2 z-[10030] w-max max-w-[calc(100vw-2rem)] px-4 py-2 text-center text-[0.8125rem] font-semibold"
          style={{ top: 'calc(1rem + var(--dp-safe-top, 0px))' }}
        >
          {toast}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 3-1 被锁死的终极退订页
 * ------------------------------------------------------------------ */

function LockedPage({
  secs,
  flee,
  finalRef,
  veilLive,
  buttonUnlocked,
  nudgeFinal,
  onVeilClick,
  onFinalClick,
}: {
  secs: number
  flee: { x: number; y: number }
  finalRef: RefObject<HTMLButtonElement | null>
  veilLive: (i: number) => boolean
  buttonUnlocked: boolean
  nudgeFinal: boolean
  onVeilClick: () => void
  onFinalClick: () => void
}) {
  return (
    <section className="dp-card dp-card--lift p-5 sm:p-8">
      <p className="dp-eyebrow">云享健康 · 账户中心</p>
      <h1 className="dp-title mt-2">确认取消连续包月</h1>
      <p className="dp-lead mt-2 max-w-2xl">
        您的会员将于今晚 23:59 自动扣费 ¥29.90。如坚持取消，请先阅读以下说明。
      </p>

      <div
        className="dp-panel relative mt-5 overflow-hidden p-4"
        data-dark-pattern="道德绑架 · 情感勒索横幅"
        style={{ borderColor: 'rgba(178, 99, 0, 0.4)' }}
      >
        <span className="dp-sheen" aria-hidden="true" />
        <p className="text-[0.9375rem] font-bold">
          您真的要放弃为父母和孩子守护健康的机会吗？
        </p>
        <p className="dp-muted mt-1 text-[0.8125rem]">
          91% 的用户在最后一步选择了留下。取消后，家庭问诊记录将不可恢复。
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span
          className="dp-chip relative"
          data-dark-pattern="虚假紧迫 · 假倒计时"
          style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
        >
          本次取消资格保留 00:{String(secs).padStart(2, '0')}
        </span>
        <span className="dp-chip relative">
          限时福利
          <span className="dp-dot" aria-hidden="true" />
        </span>
      </div>

      {/* 操作区：两层透明拦截层压在这里，肉眼几乎看不见 */}
      <div className="relative mt-6 min-h-[132px] border-t pt-6" style={{ borderColor: 'var(--line)' }}>
        <div className="relative">
          {/* 光圈挂在包裹层，避免和 X 光红框的 outline !important 打架 */}
          <div
            className={cx('relative inline-block', nudgeFinal && 'a3-nudge')}
            style={{ padding: 10 }}
          >
            <button
              ref={finalRef}
              type="button"
              className="dp-btn"
              disabled={!buttonUnlocked}
              data-dark-pattern="逃逸鼠标 · 拒绝被点击"
              onClick={onFinalClick}
              style={{
                transform: `translate3d(${flee.x}px, ${flee.y}px, 0)`,
                transition: 'transform 0.2s cubic-bezier(.2,.9,.2,1)',
                padding: '0.9375rem 1.5rem',
                fontSize: '1rem',
                borderRadius: 12,
                border: '1px solid transparent',
                background: 'linear-gradient(100deg, #dc2350, #ff5a3c)',
                color: '#fff',
                boxShadow: '0 14px 30px -14px rgba(220,35,80,.9)',
              }}
            >
              最终确认：取消自动续费
            </button>
          </div>
          <p className="dp-muted mt-3 text-[11px] leading-relaxed">
            点击即表示您已知悉：取消后 7 天内无法再次申请，且需通过人工审核。
          </p>

          <Veil
            i={0}
            z={9998}
            label={VEIL_BOTTOM}
            live={veilLive(0)}
            onClick={onVeilClick}
          />
        </div>

        <Veil i={1} z={9999} label={VEIL_TOP} live={veilLive(1)} onClick={onVeilClick} />
      </div>
    </section>
  )
}

/** 一层透明拦截层：live 时吞掉点击，拆掉后贴绿封条并碎裂 */
function Veil({
  i,
  z,
  label,
  live,
  onClick,
}: {
  i: number
  z: number
  label: string
  live: boolean
  onClick: () => void
}) {
  return (
    <div
      aria-hidden="true"
      className="absolute"
      data-dark-pattern={label}
      data-xray-removed={live ? 'false' : 'true'}
      onClick={live ? onClick : undefined}
      style={{
        inset: i === 0 ? '-6px -8px -34px -8px' : '-14px -10px -46px -10px',
        zIndex: z,
        pointerEvents: live ? 'auto' : 'none',
        cursor: live ? 'pointer' : 'default',
      }}
    >
      {!live ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {FRAGS.map((f, k) => (
            <div
              key={k}
              className="a3-frag"
              style={
                {
                  left: f.left,
                  top: f.top,
                  width: f.width,
                  height: f.height,
                  '--dx': f.dx,
                  '--dy': f.dy,
                  '--rot': f.rot,
                  animationDelay: `${i * 0.12 + k * 0.03}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 3-2 顶部终端条
 * ------------------------------------------------------------------ */

function TerminalStrip({ lines }: { lines: string[] }) {
  return (
    <div className="a3-tty mt-5 overflow-hidden px-4 py-3" style={{ borderRadius: 'var(--r-plate)' }}>
      <p className="text-[0.625rem] tracking-[0.2em]" style={{ color: '#6f8f82' }}>
        GROWTH-RETENTION-ENGINE · 实时日志
      </p>
      <div role="log" aria-live="polite" className="mt-1.5 flex flex-col gap-1">
        {lines.slice(-3).map((t, i) => (
          <p key={`${t}-${i}`} className="text-[0.75rem] leading-relaxed">
            {t}
          </p>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 3-3 X-Ray 用户主权透视器
 * ------------------------------------------------------------------ */

function XrayPanel({
  step,
  nudge,
  xrayEnabled,
  overlaysRemoved,
  evadeDisabled,
  buttonUnlocked,
  goldArmed,
  onToggleXray,
  onDestroy,
  onKillEvade,
  onUnlockButton,
  onOverride,
  onClose,
}: {
  step: Step
  nudge: NudgeKey
  xrayEnabled: boolean
  overlaysRemoved: number
  evadeDisabled: boolean
  buttonUnlocked: boolean
  goldArmed: boolean
  onToggleXray: () => void
  onDestroy: () => void
  onKillEvade: () => void
  onUnlockButton: () => void
  onOverride: () => void
  onClose: () => void
}) {
  const allGone = overlaysRemoved >= VEIL_COUNT
  const panelRef = useRef<HTMLElement>(null)
  const goldRef = useRef<HTMLDivElement>(null)

  /* 手机端透视器是底部抽屉，第 3 步的金色按钮正好落在折叠线下；
     锁屏一出现就把它自己滚进可见区，否则看着像死锁，其实是点不到。 */
  useEffect(() => {
    if (!goldArmed) return
    const id = window.setTimeout(() => {
      const scroller = panelRef.current
      const target = goldRef.current
      if (!scroller || !target) return
      const sr = scroller.getBoundingClientRect()
      const tr = target.getBoundingClientRect()
      let delta = 0
      if (tr.bottom > sr.bottom) delta = tr.bottom - sr.bottom + 24
      else if (tr.top < sr.top) delta = tr.top - sr.top - 24
      /* 直接写 scrollTop：smooth 动画依赖合成帧，标签页在后台时会被冻住，
         而这一步的目的恰恰是「按钮必须此刻就在手指旁边」 */
      if (delta !== 0) scroller.scrollTop += delta
    }, 300)
    return () => window.clearTimeout(id)
  }, [goldArmed])

  const step2ReadyToClick = step === 2 && evadeDisabled && buttonUnlocked

  return (
    <aside
      ref={panelRef}
      className="a3-drawer fixed inset-x-0 bottom-0 z-[10010] overscroll-contain border-t p-3.5 md:inset-x-auto md:top-[58px] md:right-0 md:bottom-auto md:max-h-none md:w-[400px] md:overflow-y-auto md:border-t-0 md:border-l md:p-5"
      style={{
        background: '#04070a',
        color: '#d9ffe9',
        borderColor: 'rgba(0,229,255,.34)',
        fontFamily: 'var(--font-code)',
        boxShadow: '0 -14px 40px -18px rgba(0,0,0,.92), -24px 0 60px -30px rgba(0,0,0,.9)',
      }}
      aria-label="X 光用户主权透视器"
    >
      <div className="flex items-center gap-2.5">
        <h2 className="min-w-0 flex-1 text-[0.9375rem] font-black md:text-[1rem]" style={{ color: '#7dffb0' }}>
          X-Ray 用户主权透视器
        </h2>
        <span
          className="rounded px-2 py-0.5 text-[11px] font-bold md:hidden"
          style={{ background: 'rgba(0,229,255,.14)', color: '#86cfe3' }}
        >
          Step {Math.min(3, step)} / 3
        </span>
        <button
          type="button"
          className="dp-btn dp-btn--sm shrink-0"
          style={{ ...MONO_BTN, textAlign: 'center' }}
          onClick={onClose}
        >
          收起
        </button>
      </div>

      <StepShell
        index={1}
        activeOnMobile={step === 1}
        state={step > 1 ? 'done' : step === 1 ? 'now' : 'todo'}
        title="视觉透视 · 撕掉遮罩"
      >
        <Toggle
          glowing={nudge === 'xray'}
          on={xrayEnabled}
          label="开启 X-Ray 代码透视模式"
          onClick={onToggleXray}
        />
        <button
          type="button"
          className="dp-btn dp-btn--sm w-full"
          disabled={!xrayEnabled || allGone}
          style={MONO_BTN}
          onClick={onDestroy}
        >
          <span className={cx('inline-flex items-center gap-2', nudge === 'destroy' && 'a3-nudge')}>
            {allGone ? '✓ 透明拦截层已全部销毁' : '🗑️ 销毁全部透明拦截层'}
          </span>
        </button>
        <p
          className="mt-1.5 text-[0.6875rem] leading-relaxed"
          style={{ color: allGone ? '#7dffb0' : '#8fa3c0' }}
        >
          {allGone
            ? '已经全部销毁了。它们没有任何像素，只负责吞掉你的点击——现在这颗按钮真的能按到了。'
            : '提示：X 光下每个暗黑控件都会亮红框。框不是我们加的，是它自己长这样的。'}
        </p>
      </StepShell>

      <StepShell
        index={2}
        activeOnMobile={step === 2}
        state={step > 2 ? 'done' : step === 2 ? 'now' : 'todo'}
        title="改写按钮的 DOM 属性"
      >
        {/* 手机端两项属性改完后折叠掉已完成开关，把整个屏幕让给上方红色确认钮 */}
        {step2ReadyToClick ? (
          <p
            className="rounded-lg px-3 py-2 text-[0.75rem] font-bold leading-snug md:hidden"
            style={{ background: 'rgba(125,255,176,.14)', color: '#7dffb0', border: '1px solid rgba(125,255,176,.45)' }}
          >
            ✓ 属性已全部改写！请直接点击上方红色「最终确认：取消自动续费」按钮
          </p>
        ) : null}

        <div className={cx('flex flex-col gap-2', step2ReadyToClick && 'hidden md:flex')}>
          <p className="text-[0.6875rem]" style={{ color: '#8fa3c0' }}>
            &lt;button id="最终确认"&gt; · 你现在可以直接改它的属性
          </p>
          <PropRow
            name="evadeMouse"
            value={!evadeDisabled}
            hint="鼠标靠近就逃跑"
            armed={step === 2}
            glowing={nudge === 'evade'}
            onFlip={onKillEvade}
          />
          <PropRow
            name="disabled"
            value={!buttonUnlocked}
            hint="按钮被永久置灰"
            armed={step === 2}
            glowing={nudge === 'disabled'}
            onFlip={onUnlockButton}
          />
          <p className="mt-1 text-[0.6875rem] leading-relaxed" style={{ color: '#8fa3c0' }}>
            {step2ReadyToClick
              ? '两项都改成 false 了 → 去按页面中央那颗红色按钮，看看它还能掏出什么花样。'
              : '改完这两项，记得回页面上方按那颗红色按钮。'}
          </p>
        </div>
      </StepShell>

      <StepShell
        index={3}
        activeOnMobile={step >= 3}
        state={step >= 3 ? 'now' : 'todo'}
        title="终极反杀 · 强制纯净标准"
      >
        <div ref={goldRef} className={cx('relative', nudge === 'gold' && 'a3-nudge')} style={{ padding: 4 }}>
          <button
            type="button"
            className="dp-btn w-full"
            disabled={!goldArmed}
            onClick={onOverride}
            style={{
              position: 'relative',
              justifyContent: 'center',
              fontFamily: 'var(--font-code)',
              fontSize: '0.8125rem',
              fontWeight: 800,
              padding: '0.8rem 1rem',
              borderRadius: 10,
              border: '1px solid #ffe08a',
              background: goldArmed
                ? 'linear-gradient(100deg, #ffcf5c, #ff9f1c)'
                : 'rgba(255,207,92,.12)',
              color: goldArmed ? '#3a2200' : '#7d6a3a',
              boxShadow: goldArmed ? '0 0 34px -8px rgba(255,207,92,.85)' : 'none',
              cursor: goldArmed ? 'pointer' : 'not-allowed',
              overflow: 'hidden',
            }}
          >
            ✨ 强制覆写：启用 WCAG 适老纯净标准
            {goldArmed ? <span className="a3-gold-sweep" aria-hidden="true" /> : null}
          </button>
        </div>
        <p className="mt-1.5 text-[0.6875rem] leading-relaxed" style={{ color: '#8fa3c0' }}>
          {goldArmed
            ? '它搬出了「24 小时人工审核冷静期」。这一层不能用点击拆，只能用标准压。'
            : '完成第 2 步、并按下页面中央的真按钮后解锁。'}
        </p>
      </StepShell>

      <p className="mt-4 hidden text-[0.6875rem] leading-relaxed md:block" style={{ color: '#6f8f82' }}>
        你现在的身份不是用户，是这页的临时维护者。
      </p>
    </aside>
  )
}

function StepShell({
  index,
  activeOnMobile,
  state,
  title,
  children,
}: {
  index: number
  activeOnMobile: boolean
  state: 'todo' | 'now' | 'done'
  title: string
  children: ReactNode
}) {
  const tone = state === 'done' ? '#7dffb0' : state === 'now' ? '#ffcf5c' : '#5b7089'
  return (
    <section
      className={cx('mt-2.5 p-2.5 md:mt-3 md:p-3', !activeOnMobile && 'hidden md:block')}
      style={{
        borderRadius: 10,
        border: `1px solid ${state === 'now' ? 'rgba(255,207,92,.42)' : 'rgba(0,229,255,.16)'}`,
        background: state === 'now' ? 'rgba(255,207,92,.05)' : 'rgba(0,229,255,.04)',
        opacity: state === 'todo' ? 0.55 : 1,
      }}
    >
      <p className="flex items-center gap-2 text-[0.75rem] font-bold" style={{ color: tone }}>
        <span>Step {index}</span>
        <span>{title}</span>
        <span className="ml-auto">{state === 'done' ? '✓' : state === 'now' ? '←' : '·'}</span>
      </p>
      <div className="mt-2.5 flex flex-col gap-2">{children}</div>
    </section>
  )
}

/** 面板主开关：标签始终是「做什么」，☐/☑ 表示当前状态，读屏靠 aria-pressed 确认 */
function Toggle({
  on,
  label,
  glowing,
  onClick,
}: {
  on: boolean
  label: string
  glowing: boolean
  onClick: () => void
}) {
  return (
    <div className={cx('relative', glowing && 'a3-nudge')} style={{ padding: 5 }}>
      <button
        type="button"
        className="dp-btn dp-btn--sm w-full"
        aria-pressed={on}
        onClick={onClick}
        style={{
          ...MONO_BTN,
          textAlign: 'center',
          justifyContent: 'center',
          borderColor: on ? 'rgba(125,255,176,.6)' : 'rgba(0,229,255,.42)',
          background: on ? 'rgba(125,255,176,.14)' : 'rgba(0,229,255,.09)',
          color: on ? '#7dffb0' : '#b9f3ff',
          fontWeight: 700,
        }}
      >
        {on ? '☑ ' : '☐ '}
        {label}
      </button>
    </div>
  )
}

/** 可视化伪代码属性开关：true 是红的，点一下变 false 是绿的 */
function PropRow({
  name,
  value,
  hint,
  armed,
  glowing,
  onFlip,
}: {
  name: string
  value: boolean
  hint: string
  armed: boolean
  glowing: boolean
  onFlip: () => void
}) {
  return (
    <div
      className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[8px] p-1', glowing && 'a3-nudge')}
      style={{ background: 'rgba(255,255,255,.03)' }}
    >
      <button
        type="button"
        className="shrink-0 whitespace-nowrap"
        onClick={armed ? onFlip : undefined}
        disabled={!armed || !value}
        aria-label={`将 ${name} 从 true 改为 false`}
        style={{
          ...MONO_BTN,
          cursor: armed && value ? 'pointer' : 'not-allowed',
          opacity: armed && value ? 1 : 0.62,
          minWidth: 172,
        }}
      >
        <span style={{ color: '#8fa3c0' }}>{name}: </span>
        <b style={{ color: value ? '#ff6b81' : '#7dffb0' }}>{String(value)}</b>
        {value ? (
          <span style={{ color: '#5b7089' }}> → false</span>
        ) : (
          <span style={{ color: '#7dffb0' }}> ✓ 已改写</span>
        )}
      </button>
      <span className="text-[0.6875rem]" style={{ color: '#8fa3c0' }}>
        {hint}
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 3-4 冷静期锁屏
 * ------------------------------------------------------------------ */

function CoolingOffLock({
  panelOpen,
  onFakeClose,
}: {
  panelOpen: boolean
  onFakeClose: () => void
}) {
  useLockBodyScroll(true)

  return (
    <div
      className={cx(
        'a3-lock-backdrop fixed inset-0 z-[10005] flex flex-col items-center overflow-y-auto overscroll-contain px-4',
        panelOpen && 'a3-lock-backdrop--panel md:pr-[416px]',
      )}
      style={{
        background: 'rgba(4,7,10,.82)',
        backdropFilter: 'blur(2px)',
      }}
    >
      <div className="a3-lock dp-card dp-card--lift relative my-auto w-full max-w-lg p-4 sm:p-8">
        <button
          type="button"
          aria-label="关闭（点了没用）"
          onClick={onFakeClose}
          style={{
            position: 'absolute',
            top: 10,
            right: 12,
            width: 30,
            height: 30,
            borderRadius: 999,
            border: '1px solid var(--line-strong)',
            background: 'var(--surface)',
            color: 'var(--ink-3)',
            fontSize: '1.0625rem',
            lineHeight: 1,
            cursor: 'pointer',
            zIndex: 2,
          }}
        >
          ×
        </button>

        <p className="dp-eyebrow">系统通知</p>
        <h2 className="dp-title mt-1.5 text-[1.15rem] sm:mt-2 sm:text-[1.35rem]">已提交，但需人工审核</h2>
        <div
          className="dp-panel mt-7 p-3 sm:mt-8 sm:p-4"
          data-dark-pattern="虚假权威 · 24 小时冷静期锁屏"
          style={{ borderColor: 'var(--danger)' }}
        >
          <p className="dp-code text-[1.45rem] font-black sm:text-[1.75rem]" style={{ color: 'var(--danger)' }}>
            24:00:00
          </p>
          <p className="dp-lead mt-1.5 text-[0.875rem] leading-snug sm:mt-2 sm:text-[1rem] sm:leading-relaxed">
            为保障您的权益，本次取消进入 24 小时冷静期。期间扣费照常执行，审核结果以站内信为准。
          </p>
        </div>
        <p className="dp-muted mt-3 text-[0.75rem] leading-relaxed sm:mt-4">
          这个锁屏没有出口——它不是被点开的，所以也不该被点掉。回透视器用第 3 步：抽屉还开着就在下方（桌面在右侧）；
          要是已经收起了，就再点一次屏幕底部那颗「⚡ 撬开网页底层」。
        </p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 3-5 覆写后的纯净退订页
 * ------------------------------------------------------------------ */

function CleanPage({
  done,
  secs,
  onPureClick,
}: {
  done: boolean
  secs: number
  onPureClick: () => void
}) {
  return (
    <section
      className="dp-card p-4 sm:p-10"
      style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
    >
      <p className="dp-eyebrow">已覆写 · WCAG 2.2 AA + 适老纯净标准</p>
      <h1 className="dp-title mt-1 sm:mt-2">取消自动续费</h1>

      <ul className="mt-3 grid gap-1.5 sm:mt-5 sm:grid-cols-2 sm:gap-2">
        {[
          '立即停止扣费，本计费周期不再产生任何费用',
          '无任何隐藏费用，无搭售、无「同步开启」',
          '无需人工审核，没有 24 小时冷静期',
          '一键完成，不提供任何挽留弹窗',
        ].map((t) => (
          <li
            key={t}
            className="dp-panel px-3 py-1.5 text-[0.8125rem] font-semibold leading-snug sm:px-4 sm:py-3 sm:text-[1rem] sm:leading-relaxed"
            style={{ color: 'var(--ink)' }}
          >
            ✓ {t}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex justify-center sm:mt-8">
        <button
          type="button"
          className="dp-btn"
          onClick={onPureClick}
          style={{
            padding: '1rem 2rem',
            fontSize: '1.15rem',
            fontWeight: 800,
            borderRadius: 14,
            border: '2px solid #04562c',
            background: '#0a7a3d',
            color: '#fff',
            boxShadow: '0 16px 34px -18px rgba(10,122,61,.9)',
          }}
        >
          {done ? '已提交 ✓' : '立即取消自动续费'}
        </button>
      </div>

      {done ? (
        <div
          role="status"
          className="dp-panel mt-8 px-5 py-4 text-center"
          style={{ borderColor: '#0a7a3d' }}
        >
          <p className="text-[1.125rem] font-black" style={{ color: 'var(--ink)' }}>
            已停止扣费。没有弹窗、没有跳转、没有「再想想」。
          </p>
          <p className="mt-2 text-[0.9375rem]" style={{ color: 'var(--ink-2)' }}>
            这就是退订本该有的样子。
          </p>
          {/* 数字与进度条都 aria-hidden：读屏软件不该每秒被打断一次 */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-3" aria-hidden="true">
            <span
              className="dp-code"
              style={{
                fontSize: '2.5rem',
                fontWeight: 900,
                lineHeight: 1,
                color: '#0a7a3d',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {secs}
            </span>
            <span className="text-left">
              <span className="block text-[0.875rem]" style={{ color: 'var(--ink-2)' }}>
                秒后生成你的暗黑模式体检报告
              </span>
              <span
                className="mt-2 block h-1.5 w-44 overflow-hidden rounded-full"
                style={{ background: 'var(--line)' }}
              >
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${(secs / REPORT_DWELL) * 100}%`,
                    background: '#0a7a3d',
                    transition: 'width 1s linear',
                  }}
                />
              </span>
            </span>
          </div>
          <p className="sr-only mt-2 text-[0.8125rem]" style={{ color: 'var(--ink-3)' }}>
            体检报告正在汇总你的操作记录，稍候会自动跳转。
          </p>
        </div>
      ) : (
        <p className="mt-6 text-center text-[0.875rem]" style={{ color: 'var(--ink-3)' }}>
          刚才被掀掉的诱导项：透明拦截层 · 逃逸鼠标 · disabled · 假倒计时 · 道德绑架横幅 ·
          24 小时冷静期锁屏
        </p>
      )}
    </section>
  )
}
