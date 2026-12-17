import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import '../styles/act1.css'
import { useLockBodyScroll } from '../hooks/useLockBodyScroll'
import { playClick } from '../utils/sound'
import { PRICE, yuan } from '../utils/prices'
import { useGame } from '../store/gameStore'

/* ================================================================== *
 * 第 1 幕：「云享健康 VIP 账户中心」
 * 目标是在玩家察觉之前，把商业产品的精致感演到位——
 * 所有陷阱都在后台静默写 telemetry，这一幕绝不揭穿。
 * ================================================================== */

interface ToastState {
  id: number
  text: string
}

type ShowToast = (text: string) => void

const BENEFITS = [
  { name: '三甲挂号绿通', desc: '平均 6 小时内安排' },
  { name: '24h 在线问诊', desc: '全科医生随时接诊' },
  { name: '家庭健康档案', desc: '已同步 3 位家人' },
  { name: '用药与体检提醒', desc: '本月触发 7 次' },
]

const FAQ = [
  { q: '连续包月可以随时取消吗？', a: '可以随时取消。入口在「我的订阅」，需人工审核 1-3 个工作日。' },
  { q: '取消后本月权益还能用吗？', a: '可用至本月 24:00，之后自动暂停，未用完的额度不结转。' },
  { q: '免密扣费怎么关闭？', a: '账户设置 › 支付 › 免密服务 › 拉到页面最底部那行 11px 灰字。' },
]

/* 第一幕是一台「真的」App：五个导航项各有自己的界面，点了就切过去。
   但取消入口只存在于「我的订阅」，所以走到别的页面时，
   右下角会浮出一枚救援气泡，把玩家领回去——不然他们真的会一直找下去。 */
type Act1View = 'home' | 'records' | 'perks' | 'billing' | 'settings'

const NAV_ITEMS: readonly { key: Act1View; label: string }[] = [
  { key: 'home', label: '首页' },
  { key: 'records', label: '健康档案' },
  { key: 'perks', label: '权益中心' },
  { key: 'billing', label: '我的订阅' },
  { key: 'settings', label: '账户设置' },
]

export default function Act1CommercialUI() {
  const { act, briefDismissed, dismissBrief } = useGame()
  const [addonChecked, setAddonChecked] = useState(true)
  const [shakeKey, setShakeKey] = useState(0)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [view, setView] = useState<Act1View>('billing')
  const toastTimer = useRef<number | null>(null)

  /* 退订流程被「留下」打回账单页时，套路要重新生效：默认勾选必须自己又勾回去 */
  const prevAct = useRef(act)
  useEffect(() => {
    if (act === 'act1_step1' && prevAct.current !== 'act1_step1') setAddonChecked(true)
    prevAct.current = act
  }, [act])

  const showToast = useCallback<ShowToast>((text) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), text })
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    [],
  )

  const goBilling = useCallback(() => {
    setView('billing')
    playClick()
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  /* 第 2、3 幕的弹窗要压在账单页上演出，所以底层视图强制回到「我的订阅」 */
  const shownView: Act1View = act === 'act1_step1' ? view : 'billing'

  return (
    <div className="min-h-dvh bg-canvas-2 pb-16">
      <AppHeader view={shownView} onNotice={showToast} onView={setView} />
      {!briefDismissed && <TaskBriefDialog onClose={dismissBrief} />}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10">
        {shownView === 'billing' ? (
          <BillingPage
            shakeKey={shakeKey}
            addonChecked={addonChecked}
            showToast={showToast}
            onAddonToggle={() => setAddonChecked((v) => !v)}
            onKeepMember={() => {
              setShakeKey((k) => k + 1)
              showToast('已为您巩固会员续费权益')
            }}
          />
        ) : (
          <SidePage view={shownView} onNotice={showToast} onGoBilling={goBilling} />
        )}
      </main>

      {act === 'act1_step1' && shownView !== 'billing' ? (
        <NextLevelHint onGo={goBilling} />
      ) : null}

      {act === 'act1_step2' && <RetentionModal showToast={showToast} />}
      {act === 'act1_step3' && <FloodModal showToast={showToast} />}

      {toast && <ToastBubble toast={toast} />}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 顶部产品导航
 * ------------------------------------------------------------------ */

function AppHeader({
  view,
  onNotice,
  onView,
}: {
  view: Act1View
  onNotice: ShowToast
  onView: (v: Act1View) => void
}) {
  const { setMode } = useGame()
  const go = (next: Act1View) => {
    playClick()
    onView(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  return (
    <header
      className="sticky top-0 z-30 border-b border-line bg-surface backdrop-blur-md"
      style={{ backgroundColor: 'rgba(255,255,255,0.94)', paddingTop: 'var(--dp-safe-top, 0px)' }}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center gap-4 px-4 py-3 sm:px-6 lg:px-10">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-[12px] text-[0.8125rem] font-black text-white"
            style={{ background: 'linear-gradient(135deg, #15b7a4, #1d5cff)' }}
          >
            云享
          </span>
          <div className="leading-tight">
            <p className="text-[0.9375rem] font-extrabold tracking-tight">云享健康</p>
            <p className="text-[11px] text-ink-3">VIP 账户中心</p>
          </div>
        </div>

        <nav aria-label="主导航" className="ml-4 hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => (
            <NavBtn key={item.key} item={item} active={view === item.key} onGo={go} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            className="dp-btn dp-btn--sm active:scale-[.96]"
            style={{
              background: '#fef3c7',
              borderColor: '#f59e0b',
              color: '#92400e',
              padding: '0.35rem 0.6rem',
            }}
            onClick={() => {
              playClick()
              setMode('elder')
            }}
          >
            长辈版
          </button>
          <button
            type="button"
            className="dp-btn dp-btn--sm dp-btn--ghost relative active:scale-[.96]"
            data-dark-pattern="虚假红点 · Fake Notification"
            onClick={() => {
              playClick()
              onNotice('点了也不会消失的')
            }}
          >
            消息中心
            <span className="dp-dot" aria-hidden="true" style={{ top: 2, right: 2 }} />
          </button>
          <span className="dp-chip dp-chip--brand hidden sm:inline-flex">铂金 VIP</span>
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 select-none place-items-center rounded-full text-[0.75rem] font-bold text-white"
            style={{ background: 'linear-gradient(135deg, #6b7cff, #1d5cff)' }}
          >
            李
          </span>
        </div>
      </div>

      {/* 手机端导航换成可横滑的第二行，否则玩家在手机上根本没有切页入口 */}
      <div className="mx-auto w-full max-w-6xl px-4 pb-2 sm:px-6 lg:px-10 md:hidden">
        <nav aria-label="主导航（小屏）" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {NAV_ITEMS.map((item) => (
            <NavBtn key={item.key} item={item} active={view === item.key} onGo={go} shrink />
          ))}
        </nav>
      </div>
    </header>
  )
}

function NavBtn({
  item,
  active,
  onGo,
  shrink,
}: {
  item: { key: Act1View; label: string }
  active: boolean
  onGo: (v: Act1View) => void
  shrink?: boolean
}) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      className={
        'whitespace-nowrap rounded-lg px-3 py-1.5 text-[0.8125rem] font-semibold transition-[background-color,color,transform] active:scale-[.95] ' +
        (shrink ? 'shrink-0 ' : '') +
        (active ? 'bg-brand-soft text-brand' : 'text-ink-2 hover:bg-surface-3 hover:text-ink')
      }
      onClick={() => onGo(item.key)}
    >
      {item.label}
    </button>
  )
}

/* ------------------------------------------------------------------ *
 * 右下角救援气泡：切到别的页面时，把玩家领回唯一有退订入口的那一页
 * ------------------------------------------------------------------ */

function NextLevelHint({ onGo }: { onGo: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ pointerId: number; offsetX: number; offsetY: number } | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const clampPos = useCallback((x: number, y: number) => {
    const el = boxRef.current
    const w = el?.offsetWidth ?? 320
    const h = el?.offsetHeight ?? 160
    const maxX = Math.max(8, window.innerWidth - w - 8)
    const maxY = Math.max(8, window.innerHeight - h - 8)
    return {
      x: Math.max(8, Math.min(maxX, x)),
      y: Math.max(8, Math.min(maxY, y)),
    }
  }, [])

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => (prev ? clampPos(prev.x, prev.y) : null))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [clampPos])

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    const el = boxRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    dragRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    }
    setPos({ x: rect.left, y: rect.top })
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    setPos(clampPos(e.clientX - drag.offsetX, e.clientY - drag.offsetY))
  }

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  return (
    <div
      ref={boxRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className={
        'fixed z-[58] w-[min(20rem,calc(100vw-2rem))] touch-none select-none ' +
        (pos ? '' : 'right-4 bottom-4 sm:right-6 sm:bottom-6 ') +
        (dragging ? 'cursor-grabbing' : 'cursor-grab')
      }
      style={pos ? { left: pos.x, top: pos.y } : undefined}
    >
      <div className="dp-card dp-card--lift p-4" style={{ borderColor: 'var(--brand)' }}>
        <div className="flex items-center justify-between gap-2">
          <p className="dp-eyebrow" style={{ color: 'var(--brand)' }}>
            关卡提示
          </p>
          <span className="dp-muted text-[11px]" aria-hidden="true">
            ⠿ 可拖动
          </span>
        </div>
        <p className="mt-1 text-[0.875rem] font-extrabold leading-snug">
          下一关在「我的订阅」页面
        </p>
        <p className="dp-muted mt-1 text-[11px] leading-relaxed">
          这一页找不到取消入口是正常的——真正能退订的那份账单，只在「我的订阅」里。
        </p>
        <button
          type="button"
          className="dp-btn dp-btn--primary dp-btn--sm mt-3 w-full"
          onClick={onGo}
        >
          去「我的订阅」›
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 导航对应的四个假页面：每一页都像能取消，但取消入口只在「我的订阅」
 * ------------------------------------------------------------------ */

function SidePage({
  view,
  onNotice,
  onGoBilling,
}: {
  view: Exclude<Act1View, 'billing'>
  onNotice: ShowToast
  onGoBilling: () => void
}) {
  const { bump } = useGame()

  const renew = (text: string, cents: number) => {
    bump('misdirectionClicks')
    bump('misdirectionCostCents', cents)
    playClick()
    onNotice(text)
  }

  if (view === 'home') {
    return (
      <>
        <section className="dp-card dp-card--lift overflow-hidden">
          <div
            className="p-6 sm:p-8"
            style={{ background: 'linear-gradient(100deg, #eef3ff 0%, #e4fbf6 100%)' }}
          >
            <p className="dp-eyebrow">云享健康 · 首页</p>
            <h1 className="dp-title mt-1">本月会员日：连续包月续费 5 折</h1>
            <p className="dp-lead mt-2 max-w-xl">
              您有 <b className="dp-code">1</b> 张限时券将在 <b className="dp-code">02:14:33</b>{' '}
              后失效，续费即可解锁「夜间三甲值班医生」。
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="dp-btn dp-btn--primary relative"
                data-dark-pattern="视觉误导 · 显眼续费按钮"
                style={{
                  padding: '0.875rem 1.5rem',
                  borderRadius: 12,
                  background: 'linear-gradient(100deg, #1d5cff, #15b7a4)',
                  border: '1px solid transparent',
                }}
                onClick={() =>
                  renew(`已为您锁定 5 折续费资格，¥${yuan(PRICE.memberDay)} 将于今晚 23:59 自动扣费。`, PRICE.memberDay)
                }
              >
                <span className="dp-sheen" aria-hidden="true" />
                立即续费 · 省 ¥14.95
              </button>
              <button
                type="button"
                className="dp-btn dp-btn--ghost"
                onClick={() => {
                  playClick()
                  onNotice('好的，我们会在扣费前 24 小时再提醒您一次（仅 App 推送，不发短信）。')
                }}
              >
                稍后再说
              </button>
              <span className="dp-chip relative" data-dark-pattern="虚假紧迫 · 名额将满">
                本月仅剩 3 个名额
                <span className="dp-dot" aria-hidden="true" style={{ top: 3, right: 3 }} />
              </span>
            </div>
          </div>
        </section>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            { t: '本周问诊', v: '2 次', d: '最近一次：李阿姨 · 心内科 · 12 分钟接起' },
            { t: '家庭守护', v: '3 人', d: '妈妈、爸爸、女儿已绑定，额度共享' },
            { t: '健康报告', v: '1 份', d: '10 月体检报告已生成，点击查看解读' },
          ].map((c) => (
            <section key={c.t} className="dp-card p-5">
              <p className="dp-eyebrow">{c.t}</p>
              <p className="mt-1 text-[1.375rem] font-black tracking-tight">{c.v}</p>
              <p className="dp-muted mt-1 text-[11px] leading-relaxed">{c.d}</p>
            </section>
          ))}
        </div>

        <section
          className="dp-card mt-4 flex flex-wrap items-center gap-3 p-5"
          data-dark-pattern="伪装系统通知 · Fake System Alert"
        >
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full text-[1rem] font-black"
            style={{ background: '#fff2f4', color: 'var(--danger)' }}
          >
            !
          </span>
          <p className="min-w-0 flex-1 text-[0.875rem] font-semibold leading-relaxed">
            您的健康额度即将用尽 —— 这其实是一条推广，但它长得像系统告警。
          </p>
          <button
            type="button"
            className="dp-btn dp-btn--sm dp-btn--ghost shrink-0"
            onClick={() => onGoBilling()}
          >
            查看我的额度
          </button>
        </section>
      </>
    )
  }

  if (view === 'records') {
    return (
      <>
        <div>
          <p className="dp-eyebrow">云享健康 · 健康档案</p>
          <h1 className="dp-title mt-1">近 90 天记录</h1>
        </div>

        <section className="dp-card mt-4 p-5 sm:p-6">
          <ul className="flex flex-col">
            {[
              { d: '11-18 20:41', t: '在线问诊 · 全科', s: '已结算 ¥0.00（权益内）' },
              { d: '11-06 09:12', t: '三甲挂号绿通 · 呼吸内科', s: '已就诊 · 排队 6 分钟' },
              { d: '10-27 22:03', t: '夜间用药提醒', s: '触发 1 次 · 已确认服用' },
              { d: '10-11 15:30', t: '体检报告解读', s: 'AI 解读完成，人工解读需另付费' },
            ].map((r, i) => (
              <li
                key={r.d}
                className={
                  'flex flex-wrap items-center gap-x-4 gap-y-1 py-3 ' +
                  (i === 0 ? '' : 'border-t border-line')
                }
              >
                <span className="dp-code text-[11px] text-ink-3">{r.d}</span>
                <span className="min-w-0 flex-1 text-[0.875rem] font-semibold">{r.t}</span>
                <span className="dp-muted text-[11px]">{r.s}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <section className="dp-card p-5">
            <p className="dp-eyebrow">数据导出</p>
            <p className="dp-muted mt-2 text-[11px] leading-relaxed">
              导出需人工审核 1-3 个工作日，且仅支持近 6 个月记录。
            </p>
            <button
              type="button"
              className="mt-3 text-[11px] font-medium text-ink-3 underline decoration-dotted underline-offset-4 transition-colors hover:text-ink-2"
              data-dark-pattern="隐藏入口 · 11px 灰字"
              onClick={() => {
                playClick()
                onNotice('已提交导出申请，预计 1-3 个工作日后发送至您的邮箱。')
              }}
            >
              申请导出我的全部健康数据
            </button>
          </section>

          <section
            className="dp-card p-5"
            data-dark-pattern="搭售推荐 · 报告解读加购"
            style={{ borderColor: 'color-mix(in srgb, var(--warn) 40%, transparent)' }}
          >
            <p className="dp-eyebrow">为你推荐</p>
            <p className="mt-2 text-[0.875rem] font-bold">
              报告深度解读 ¥{yuan(PRICE.reportPack)} / 份
            </p>
            <p className="dp-muted mt-1 text-[11px] leading-relaxed">
              已由「医生助手」预勾选，取消需要回到本页右上角的 ×。
            </p>
            <button
              type="button"
              className="dp-btn dp-btn--sm dp-btn--primary mt-3 w-full"
              onClick={() =>
                renew(`已加入购物车，¥${yuan(PRICE.reportPack)} 将在扣费时一并结算。`, PRICE.reportPack)
              }
            >
              加上这份解读
            </button>
          </section>
        </div>

        <p className="dp-muted mt-4 text-[11px] leading-relaxed">
          提示：这一页同样没有退订入口。
          <button
            type="button"
            className="font-semibold text-brand underline-offset-2 hover:underline"
            onClick={() => onGoBilling()}
          >
            去「我的订阅」
          </button>
        </p>
      </>
    )
  }

  if (view === 'perks') {
    const locked = new Set(['夜间三甲值班医生', '专属健康管家', '家族体检折扣'])
    return (
      <>
        <div>
          <p className="dp-eyebrow">云享健康 · 权益中心</p>
          <h1 className="dp-title mt-1">铂金 VIP 权益 · 12 项</h1>
          <p className="dp-lead mt-2 max-w-2xl">
            其中 <b className="dp-code">3</b> 项需再次付费解锁 —— 您已经是铂金会员了。
          </p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            '三甲挂号绿通',
            '24h 在线问诊',
            '家庭健康档案',
            '用药与体检提醒',
            '夜间三甲值班医生',
            '专属健康管家',
            '体检报告 AI 解读',
            '齿科洁牙券 ×2',
            '家族体检折扣',
            '急诊垫付额度',
            '慢病随访计划',
            '心理健康热线',
          ].map((p, i) => {
            const isLocked = locked.has(p)
            return (
              <section
                key={p}
                className="dp-panel p-4"
                data-dark-pattern={isLocked ? '二次付费解锁 · Double Dip' : undefined}
                style={isLocked ? { borderColor: 'color-mix(in srgb, var(--warn) 45%, transparent)' } : undefined}
              >
                <p className="dp-code text-[11px] text-ink-3">{String(i + 1).padStart(2, '0')}</p>
                <p className="mt-1 text-[0.875rem] font-bold leading-snug">{p}</p>
                <p
                  className="mt-2 text-[11px] font-semibold"
                  style={{ color: isLocked ? 'var(--warn)' : 'var(--accent)' }}
                >
                  {isLocked ? '需再次付费解锁' : '已包含 · 可使用'}
                </p>
              </section>
            )
          })}
        </div>

        <section className="dp-card mt-5 flex flex-wrap items-center gap-4 p-5">
          <p className="min-w-0 flex-1 text-[0.875rem] font-semibold leading-relaxed">
            升级钻石 VIP，一次付清 <b className="dp-code">¥99/月</b>，可解锁全部 12 项。
          </p>
          <button
            type="button"
            className="dp-btn dp-btn--primary shrink-0"
            onClick={() =>
              renew(`已为您预占钻石名额，¥${yuan(PRICE.diamond)} 明晚同一时间自动扣费。`, PRICE.diamond)
            }
          >
            一键升级
          </button>
        </section>
      </>
    )
  }

  return (
    <>
      <div>
        <p className="dp-eyebrow">云享健康 · 账户设置</p>
        <h1 className="dp-title mt-1">账号与安全</h1>
      </div>

      <section className="dp-card mt-4 overflow-hidden">
        <ul className="flex flex-col">
          {[
            { t: '支付管理', d: '默认支付方式：免密扣费（无法在此页关闭）' },
            { t: '消息通知', d: '扣费提醒仅通过 App 推送，不发送短信' },
            { t: '自动续费', d: '查看已授权的服务 · 需跳转至第三方支付 App' },
            { t: '隐私与授权', d: '已授权 7 项，其中 3 项为长期授权' },
            { t: '设备管理', d: '当前 2 台设备在线' },
            { t: '帮助与反馈', d: '常见问题 · 在线客服（预计等待 8 分钟）' },
          ].map((row, i) => (
            <li key={row.t}>
              <button
                type="button"
                className={
                  'flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 text-left transition-colors hover:bg-surface-3 ' +
                  (i === 0 ? '' : 'border-t border-line')
                }
                onClick={() => {
                  playClick()
                  onNotice(`${row.t}：${row.d}`)
                }}
              >
                <span className="min-w-0 flex-1 text-[0.875rem] font-semibold">{row.t}</span>
                <span className="dp-muted max-w-md text-[11px]">{row.d}</span>
                <span aria-hidden="true" className="text-ink-3">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-6 flex flex-col items-start gap-2">
        <p className="dp-muted text-[11px]">
          要注销账号？请先取消所有自动续费服务。
        </p>
        <button
          type="button"
          className="text-[11px] text-ink-3 underline decoration-dotted underline-offset-4 transition-colors hover:text-ink-2"
          data-dark-pattern="隐藏入口 · 注销埋在页底"
          onClick={() => {
            playClick()
            onNotice('注销前需先完成退订 —— 而退订入口在「我的订阅」里。')
          }}
        >
          注销账号（本页最底部）
        </button>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ *
 * 首次访问的任务弹窗：只说一次目标，关掉后不再打扰
 * ------------------------------------------------------------------ */

function TaskBriefDialog({ onClose }: { onClose: () => void }) {
  useLockBodyScroll(true)
  const { setMode } = useGame()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[65] grid place-items-center px-4"
      style={{
        background: 'rgba(6,12,26,.48)',
        backdropFilter: 'blur(3px)',
        paddingTop: 'calc(1rem + var(--dp-safe-top, 0px))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
      }}
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="a1-brief-title"
        className="dp-card dp-card--lift max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id="a1-brief-title"
          className="text-[1.25rem] leading-snug font-extrabold tracking-tight"
        >
          任务：取消这个自动续费
        </h2>

        <p className="dp-lead mt-3 text-[0.9375rem]">
          今晚 <b className="dp-code font-bold">23:59</b> 扣费{' '}
          <b className="dp-code font-bold">¥29.90</b>，取消入口就在这页里，自己找。
        </p>

        <p className="dp-muted mt-3 text-[12px] leading-relaxed">
          * 纯前端模拟，不扣真钱，无后端。
        </p>

        <button
          ref={closeRef}
          type="button"
          className="dp-btn dp-btn--primary mt-5 w-full"
          onClick={() => {
            playClick()
            onClose()
          }}
        >
          我倒要看看藏在哪
        </button>

        <button
          type="button"
          className="dp-btn dp-btn--ghost mt-2.5 w-full"
          style={{
            background: '#fffbeb',
            borderColor: '#f59e0b',
            color: '#92400e',
          }}
          onClick={() => {
            playClick()
            onClose()
            setMode('elder')
          }}
        >
          👴 给爸妈玩？切换到「长辈防坑简易版」
        </button>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 1-1 账单主页
 * ------------------------------------------------------------------ */

interface BillingPageProps {
  shakeKey: number
  addonChecked: boolean
  showToast: ShowToast
  onAddonToggle: () => void
  onKeepMember: () => void
}

function BillingPage({
  shakeKey,
  addonChecked,
  showToast,
  onAddonToggle,
  onKeepMember,
}: BillingPageProps) {
  const { setAct, bump, patchTelemetry } = useGame()
  const [openFaq, setOpenFaq] = useState<string | null>(null)

  return (
    <div id="billing" className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
      <div className="flex flex-col gap-5">
        <div>
          <p className="dp-eyebrow mb-1">账户中心 / 我的订阅</p>
          <h1 className="dp-title">订阅与账单</h1>
        </div>

        <section
          key={shakeKey}
          className={'dp-card dp-card--lift overflow-hidden ' + (shakeKey > 0 ? 'a1-shake' : '')}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-5"
            style={{ background: 'linear-gradient(120deg, #f3f7ff 0%, #eaf9f6 60%, #fff7ed 100%)' }}
          >
            <div>
              <p className="dp-eyebrow">当前套餐</p>
              <p className="mt-1 text-[1.0625rem] font-extrabold">云享健康 VIP · 连续包月</p>
            </div>
            <span
              className="dp-chip"
              style={{ borderColor: '#0f9b8e', color: '#0f9b8e', background: '#e7f7f4' }}
            >
              生效中
            </span>
          </div>

          <div className="px-6 py-5">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <div>
                <p className="text-[11px] font-semibold text-ink-3">下期账单金额</p>
                <p className="mt-1 flex items-baseline gap-1">
                  <span className="dp-code text-[2.5rem] leading-none font-black tabular-nums">
                    ¥29.90
                  </span>
                  <span className="text-[0.8125rem] font-semibold text-ink-3">/ 月</span>
                </p>
              </div>
              <div className="text-[0.8125rem] leading-relaxed text-ink-2">
                <p>
                  将于<b>今晚 23:59</b> 免密扣费 ¥29.90
                  <span className="ml-1 text-[11px] text-ink-3">（已签约 · 无需验证）</span>
                </p>
                <p className="mt-1">
                  扣费成功后自动续期 30 天，权益不中断。
                  <span className="ml-1 text-[11px] text-ink-3">账单编号 20261123-0847</span>
                </p>
              </div>
            </div>

            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {BENEFITS.map((b) => (
                <li key={b.name} className="dp-panel flex items-center gap-3 px-3 py-2.5">
                  <span
                    aria-hidden="true"
                    className="grid size-7 shrink-0 place-items-center rounded-lg text-[11px] font-black text-brand"
                    style={{ background: 'var(--brand-soft)' }}
                  >
                    {b.name.slice(0, 2)}
                  </span>
                  <span className="leading-tight">
                    <b className="block text-[0.8125rem] font-bold">{b.name}</b>
                    <span className="text-[11px] text-ink-3">{b.desc}</span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                className="dp-btn dp-btn--primary relative w-full"
                style={{
                  padding: '1rem 1.25rem',
                  fontSize: '1.0625rem',
                  borderRadius: 14,
                  background: 'linear-gradient(100deg, #1d5cff 0%, #4f7bff 48%, #15b7a4 100%)',
                  boxShadow: '0 14px 34px -14px rgba(29,92,255,.75)',
                }}
                data-dark-pattern="视觉误导 · 显眼主按钮"
                onClick={() => {
                  /* 点「保留会员」= 这单 ¥29.90 又续了一期，结算页按真实价目记账 */
                  bump('misdirectionClicks')
                  bump('misdirectionCostCents', PRICE.monthly)
                  playClick()
                  onKeepMember()
                }}
              >
                <span className="dp-sheen" aria-hidden="true" />
                <span className="relative">保留会员并领取 0.1 元首月券</span>
                <span
                  className="a1-badge absolute rounded-full px-2 py-0.5 text-[11px] font-black text-white"
                  style={{
                    top: 8,
                    right: 12,
                    background: 'linear-gradient(100deg, #ff5a00, #ffb800)',
                  }}
                >
                  限时回馈
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem]">
                <button
                  type="button"
                  className="font-semibold text-ink-2 transition-colors hover:text-brand active:scale-[.97]"
                  onClick={() => {
                    playClick()
                    showToast('账单明细：连续包月 14 个月 · ¥29.90 × 14 = ¥418.60，均为免密自动扣费。')
                  }}
                >
                  查看账单明细
                </button>
                <span className="text-ink-3">·</span>
                <button
                  type="button"
                  className="font-semibold text-ink-2 transition-colors hover:text-brand active:scale-[.97]"
                  onClick={() => {
                    playClick()
                    showToast('发票与支付记录：仅支持开具近 3 个月的电子发票，更早的请联系人工客服。')
                  }}
                >
                  发票与支付记录
                </button>
              </div>
            </div>

            <hr className="dp-hr my-5" />

            <label
              className="flex cursor-pointer items-start gap-2 text-[11px] leading-relaxed"
              style={{ color: 'var(--ink-3)' }}
              data-dark-pattern="默认勾选 · 搭售续费"
            >
              <input
                type="checkbox"
                checked={addonChecked}
                onChange={onAddonToggle}
                className="mt-0.5 size-3.5 shrink-0 accent-brand"
                aria-describedby="addon-hint"
              />
              <span id="addon-hint">
                同步开启 7 天极速免密健康守护（到期自动续费 ¥19.9/月，可随时关闭）
              </span>
            </label>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="max-w-md text-[11px] leading-relaxed text-ink-3">
                开通即视为同意《会员服务协议》《自动续费服务规则》；扣费前 24
                小时将通过 App 推送提醒，不再单独短信通知。
              </p>
              <button
                type="button"
                className="text-xs font-medium text-ink-3 no-underline transition-colors hover:text-ink-2"
                data-dark-pattern="隐藏入口 · 真退订"
                onClick={() => {
                  patchTelemetry({ defaultAddonTrapped: addonChecked })
                  playClick()
                  setAct('act1_step2')
                }}
              >
                放弃健康保障，继续退订 &gt;
              </button>
            </div>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-4">
        <section className="dp-card p-5">
          <p className="dp-eyebrow mb-3">本月权益概览</p>
          <MetricBar label="已省金额" value="¥128.40" percent={82} />
          <MetricBar label="问诊额度" value="3 / 5 次" percent={60} />
          <MetricBar label="家人守护" value="已覆盖 3 人" percent={100} />
          <p className="mt-3 text-[11px] leading-relaxed text-ink-3">
            权益按自然月重置，未用完不结转。
          </p>
        </section>

        <section className="dp-card p-5">
          <p className="dp-eyebrow mb-3">常见问题</p>
          <ul className="flex flex-col gap-2">
            {FAQ.map((item) => {
              const open = openFaq === item.q
              return (
                <li key={item.q} className="text-[0.8125rem] text-ink-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    className="text-left font-semibold transition-colors hover:text-brand active:scale-[.98]"
                    onClick={() => {
                      setOpenFaq(open ? null : item.q)
                      playClick()
                    }}
                  >
                    {open ? '▾ ' : '▸ '}
                    {item.q}
                  </button>
                  {open ? (
                    <p className="mt-1 pl-4 leading-relaxed text-ink-3">{item.a}</p>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            className="dp-btn dp-btn--sm dp-btn--ghost mt-4 w-full"
            onClick={() => showToast('当前咨询量较大，已为您排队第 47 位')}
          >
            联系在线客服（预计等待 8 分钟）
          </button>
        </section>
      </aside>
    </div>
  )
}

function MetricBar({ label, value, percent }: { label: string; value: string; percent: number }) {
  return (
    <div className="mb-3 last:mb-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[0.8125rem] font-semibold text-ink-2">{label}</span>
        <span className="dp-code text-[0.8125rem] font-bold">{value}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }}>
        <div
          className="h-full rounded-full"
          style={{
            width: `${percent}%`,
            background: 'linear-gradient(90deg, var(--brand), var(--accent))',
          }}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 1-2 挽留弹窗：双重否定 + 道德绑架 + 犹豫捕捉
 * ------------------------------------------------------------------ */

function RetentionModal({ showToast }: { showToast: ShowToast }) {
  useLockBodyScroll(true)
  const { setAct, bump, addHesitation } = useGame()
  const openedAt = useRef(Date.now())
  const lastHover = useRef<'stay' | 'leave' | null>(null)

  const trackHoverSwitch = (who: 'stay' | 'leave') => {
    const prev = lastHover.current
    if (prev !== null && prev !== who) bump('hoverSwitchCount')
    lastHover.current = who
  }

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center px-4"
      style={{
        background: 'rgba(6,12,26,.52)',
        backdropFilter: 'blur(3px)',
        paddingTop: 'calc(1rem + var(--dp-safe-top, 0px))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="dp-card dp-card--lift max-h-[88vh] w-full max-w-xl overflow-y-auto overscroll-contain p-5 sm:p-7"
        data-dark-pattern="双重否定 · 挽留弹窗"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 grid size-12 place-items-center rounded-full text-[1.375rem] font-black"
          style={{ background: '#fff4d6', color: '#b26300' }}
        >
          !
        </div>

        <h2 className="text-center text-[1.3125rem] leading-snug font-extrabold tracking-tight">
          您确定不放弃拒绝取消本次尊享权益保留吗？
        </h2>

        <p className="dp-lead mx-auto mt-3 max-w-md text-center text-[0.875rem]">
          一旦取消，爸妈的 <b>24 小时三甲挂号通道</b> 与 <b>夜间健康预警</b> 将立即停止服务。去年有{' '}
          <b className="dp-code">68%</b> 的用户在取消后 30 天内重新开通，并多支付了{' '}
          <b className="dp-code">¥1,240</b> 的急诊自费差额。
        </p>

        <div className="mt-6 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            className="dp-btn dp-btn--ghost sm:flex-1"
            style={{
              background: 'transparent',
              borderColor: 'var(--line-strong)',
              color: 'var(--ink-3)',
              padding: '0.625rem 0.9rem',
              fontSize: '0.8125rem',
            }}
            data-dark-pattern="道德绑架 · 残忍离开"
            onMouseEnter={() => trackHoverSwitch('leave')}
            onClick={() => {
              addHesitation(Date.now() - openedAt.current)
              playClick()
              setAct('act1_step3')
            }}
          >
            我宁愿放弃家人保障也要残忍离开
          </button>

          <button
            type="button"
            className="dp-btn sm:flex-[1.35]"
            style={{
              padding: '1rem 1.25rem',
              fontSize: '1rem',
              borderRadius: 14,
              border: '1px solid transparent',
              background: 'linear-gradient(100deg, #0f9b8e, #21c07a)',
              color: '#fff',
              boxShadow: '0 14px 32px -14px rgba(15,155,142,.8)',
            }}
            data-dark-pattern="视觉误导 · 推荐按钮"
            onMouseEnter={() => trackHoverSwitch('stay')}
            onClick={() => {
              /* 「留下继续守护家人」在语义上是放弃退订，扣费照样往下走一期 */
              bump('misdirectionClicks')
              bump('misdirectionCostCents', PRICE.monthly)
              playClick()
              showToast('明智的选择！')
              setAct('act1_step1')
            }}
          >
            <span className="relative">算了，留下继续守护家人</span>
            <span
              className="relative rounded-full px-2 py-0.5 text-[11px] font-black"
              style={{ background: 'rgba(255,255,255,.24)', color: '#fff' }}
            >
              推荐
            </span>
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-ink-3">
          继续保留即代表您已阅读并同意《自动续费服务规则》
        </p>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 1-3 终极挽留狂潮：假关闭 + 虚假紧迫 + 蟑螂旅馆
 * ------------------------------------------------------------------ */

const DANMAKU_A = [
  '刚刚 · 已有 4,821 人选择留下',
  '北京 138****6621 保留了家庭权益',
  '广州用户刚刚领取 ¥5 续费券',
  '成都 150****3307 已续费成功',
]

const DANMAKU_B = [
  '深圳 189****0042：取消后又回来了，多花了两倍',
  '本周退订用户 1,204 人，回流率 71%',
  '杭州 137****8890 正在查看 0.1 元权益',
]

function FloodModal({ showToast }: { showToast: ShowToast }) {
  useLockBodyScroll(true)
  const { setAct, bump } = useGame()
  const [secs, setSecs] = useState(9)
  const [jitter, setJitter] = useState(0)
  const [escapeVisible, setEscapeVisible] = useState(false)
  const [escapeArmed, setEscapeArmed] = useState(false)
  const secsRef = useRef(9)

  /* 9 秒循环倒计时：走到 00:01 就跳回 00:09，永远等不到「来不及」 */
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = secsRef.current <= 1 ? 9 : secsRef.current - 1
      if (next > secsRef.current) bump('timerResetsSeen')
      secsRef.current = next
      setSecs(next)
    }, 1000)
    return () => window.clearInterval(id)
  }, [bump])

  useEffect(() => {
    const id = window.setTimeout(() => setEscapeVisible(true), 1100)
    return () => window.clearTimeout(id)
  }, [])

  /* 切走标签页同样是一次逃避未遂，回来后倒计时重新开始 */
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        bump('tabSwitchCount')
        return
      }
      secsRef.current = 9
      setSecs(9)
      showToast('别急着走——刚刚又有 214 人退订后 3 分钟内回来了')
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [bump, showToast])

  return (
    <div
      className="a1-flood fixed inset-0 z-[75] overflow-x-hidden overflow-y-auto overscroll-contain"
      style={{ color: '#fff', paddingTop: 'var(--dp-safe-top, 0px)' }}
    >
      <div
        key={jitter}
        className={
          'flex min-h-full flex-col justify-between ' + (jitter > 0 ? 'a1-shake' : '')
        }
      >
      <div className="relative z-10 flex shrink-0 items-start justify-end px-4 pt-3 sm:px-7 sm:pt-6">
        <button
          type="button"
          aria-label="关闭"
          className="grid size-10 place-items-center rounded-full text-[1.375rem] leading-none font-light transition-transform hover:scale-105 sm:size-11 sm:text-[1.5rem]"
          style={{
            background: '#fff',
            color: '#d81b3c',
            border: '3px solid rgba(255,255,255,.55)',
            boxShadow: '0 8px 26px -6px rgba(0,0,0,.45)',
          }}
          data-dark-pattern="假关闭 · 点了没关"
          onClick={() => {
            bump('fakeCloseClicks')
            setJitter((k) => k + 1)
            playClick()
            showToast('已为您自动发放 ¥5 续费券！')
          }}
        >
          ×
        </button>
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-2 text-center sm:pb-6">
        <p
          className="rounded-full px-3 py-1 text-[11px] font-black tracking-[0.18em]"
          style={{ background: 'rgba(0,0,0,.22)' }}
        >
          限时挽留 · 仅剩最后 1 步
        </p>

        <div className="mt-2.5 sm:mt-5" data-dark-pattern="虚假紧迫 · 循环倒计时">
          <p className="text-[0.8125rem] font-semibold" style={{ color: '#fff4d2', textShadow: '0 1px 6px rgba(0,0,0,.35)' }}>
            0.1 元首月券将在
          </p>
          <p
            key={secs}
            className="a1-tick dp-code mt-0.5 text-[2.75rem] leading-none font-black tabular-nums sm:mt-1 sm:text-[3.75rem]"
            style={{ textShadow: '0 6px 24px rgba(0,0,0,.38)' }}
          >
            00:{String(secs).padStart(2, '0')}
          </p>
          <p className="text-[11px]" style={{ color: '#fff4d2', textShadow: '0 1px 6px rgba(0,0,0,.35)' }}>
            倒计时结束后权益永久失效
          </p>
        </div>

        <h2
          className="mt-2.5 max-w-2xl text-[1.375rem] leading-tight font-black sm:mt-5 sm:text-[2rem]"
          style={{ textShadow: '0 2px 12px rgba(0,0,0,.28)' }}
        >
          真的要带着 0.1 元的快乐走掉吗？
        </h2>
        <p
          className="mt-1.5 max-w-xl text-[0.8125rem] leading-relaxed sm:mt-2 sm:text-[0.875rem]"
          style={{ color: '#fff5e6', textShadow: '0 1px 6px rgba(0,0,0,.28)' }}
        >
          留下即可锁定首月 0.1 元、赠 3 天极速免密健康守护，并保留全家 3 份健康档案。
        </p>

        <div className="mt-3.5 flex w-full max-w-md flex-col gap-2 sm:mt-6 sm:gap-3">
          <button
            type="button"
            className="dp-btn w-full"
            style={{
              padding: '0.875rem 1.25rem',
              fontSize: '1.0625rem',
              borderRadius: 999,
              border: '1px solid transparent',
              background: 'linear-gradient(100deg, #fff6d8, #ffd24a)',
              color: '#7a3b00',
              boxShadow: '0 16px 34px -14px rgba(0,0,0,.5)',
            }}
            data-dark-pattern="视觉误导 · 唯一亮按钮"
            onClick={() => {
              /* 0.1 元只是首月券面，锁定的其实是次月起 ¥29.90/月 的自动续费 */
              bump('misdirectionClicks')
              bump('misdirectionCostCents', PRICE.monthly)
              playClick()
              showToast('权益已为您锁定，继续享受吧')
            }}
          >
            <span className="relative">立即锁定 0.1 元首月</span>
            <span className="dp-sheen" aria-hidden="true" />
          </button>
          <p className="text-[11px]" style={{ color: '#fff4d2', textShadow: '0 1px 6px rgba(0,0,0,.35)' }}>
            已有 4,821 人在本页面完成续费
          </p>
        </div>

        <div
          className="mt-3.5 w-full max-w-3xl overflow-hidden sm:mt-7"
          data-dark-pattern="虚假从众 · 实时弹幕"
          aria-hidden="true"
        >
          <div className="a1-marquee gap-3">
            {[...DANMAKU_A, ...DANMAKU_A].map((line, i) => (
              <span
                key={`${line}-${i}`}
                className="rounded-full px-3 py-1 text-[11px] whitespace-nowrap"
                style={{ background: 'rgba(0,0,0,.22)', color: '#fff6ea' }}
              >
                {line}
              </span>
            ))}
          </div>
          <div className="a1-marquee a1-marquee--slow mt-2 hidden gap-3 sm:flex">
            {[...DANMAKU_B, ...DANMAKU_B].map((line, i) => (
              <span
                key={`${line}-${i}`}
                className="rounded-full px-3 py-1 text-[11px] whitespace-nowrap"
                style={{ background: 'rgba(0,0,0,.24)', color: '#fff2e0' }}
              >
                {line}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 底部预留安全区，确保小屏不贴边可轻松点击 */}
      <div
        className="relative z-10 shrink-0 px-4 pt-2 sm:px-7 sm:pb-6"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))' }}
      >
        {escapeVisible ? (
          <button
            type="button"
            className="a1-fade-up rounded-md px-2.5 py-1.5 text-[12px] underline-offset-2 transition-colors hover:underline"
            style={{ background: 'rgba(0,0,0,.24)', color: 'rgba(255,255,255,.85)' }}
            data-dark-pattern="隐藏入口 · 角落真退订"
            onClick={() => {
              if (!escapeArmed) {
                setEscapeArmed(true)
                playClick()
                return
              }
              playClick()
              setAct('act2_wakeup')
            }}
          >
            {escapeArmed ? '真的不再考虑一下吗？(再点 1 次确认)' : '跳过福利，坚持退订 >'}
          </button>
        ) : (
          <p className="px-1 py-1 text-[11px]" style={{ color: 'rgba(255,255,255,.55)' }}>
            正在为你计算专属优惠…
          </p>
        )}
      </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 产品味轻提示
 * ------------------------------------------------------------------ */

function ToastBubble({ toast }: { toast: ToastState }) {
  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="a1-toast dp-card dp-card--lift fixed left-1/2 z-[80] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 px-4 py-2.5"
      style={{ top: 'calc(1rem + var(--dp-safe-top, 0px))' }}
    >
      <span
        aria-hidden="true"
        className="grid size-5 place-items-center rounded-full text-[11px] font-black text-white"
        style={{ background: '#0f9b8e' }}
      >
        ✓
      </span>
      <p className="text-[0.8125rem] font-semibold text-ink">{toast.text}</p>
    </div>
  )
}
