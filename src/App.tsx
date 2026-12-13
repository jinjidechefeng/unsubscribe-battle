import { useCallback, useEffect, useState, type ReactNode } from 'react'
import Act1CommercialUI from './components/Act1CommercialUI'
import Act2EngineWakeup, { type TabQuip } from './components/Act2EngineWakeup'
import Act3XRayInspector from './components/Act3XRayInspector'
import Act4ReportAndGood from './components/Act4ReportAndGood'
import ElderSimpleMode from './components/ElderSimpleMode'
import { useMetaTraps } from './hooks/useMetaTraps'
import { ACTS, ACT_META, GAME_STORAGE_KEY, useGame, type Act } from './store/gameStore'
import { bindAudioUnlock, playClick, setMuted } from './utils/sound'

/* 顶栏跳幕控件：以前是 1-7 圆钮一排，既占地方，玩家又容易顺手误点跳回第 1 幕。
   换成下拉之后，跳幕变成两次刻意动作，长页面滚动时顶栏也矮一截。 */
function ActJump() {
  const { act, setAct } = useGame()

  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="dp-eyebrow shrink-0">跳转</span>
      <select
        className="dp-jump"
        value={act}
        aria-label="跳转到指定环节"
        onChange={(e) => {
          setAct(e.target.value as Act)
          playClick()
        }}
      >
        {ACTS.map((item) => (
          <option key={item} value={item}>
            {ACT_META[item].label}
          </option>
        ))}
      </select>
    </label>
  )
}

function TopBar() {
  const { act, muted, toggleMuted, setMode } = useGame()
  /* 第 3 幕是反杀现场：顶栏那一下拉就是一份可点的目录，
     会把玩家的视线从透视器抽屉上拽走。到第 4 幕再把它还回去。 */
  const inAct3 = act === 'act3_xray'

  return (
    <header
      className="sticky top-0 z-40 border-b border-line bg-surface backdrop-blur-md"
      style={{ backgroundColor: 'var(--surface)', paddingTop: 'var(--dp-safe-top, 0px)' }}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-10">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-[10px] text-[0.8125rem] font-black text-brand-ink"
            style={{ background: 'linear-gradient(135deg, var(--brand), var(--accent))' }}
          >
            退
          </span>
          <div className="leading-tight">
            <p className="text-[0.9375rem] font-extrabold tracking-tight">
              同意并继续：<span className="text-brand">退订大作战</span>
            </p>
            <p className="dp-eyebrow">云享健康 · 账户中心</p>
          </div>
        </div>

        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
          <span className="dp-chip dp-chip--brand hidden sm:inline-flex">反暗黑模式实验</span>
          {inAct3 ? null : <ActJump />}
          <button
            type="button"
            className="dp-btn dp-btn--sm"
            style={{
              background: '#fef3c7',
              borderColor: '#f59e0b',
              color: '#92400e',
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
            className="dp-btn dp-btn--sm dp-btn--ghost"
            aria-pressed={!muted}
            title={muted ? '开启音效' : '静音'}
            onClick={() => {
              toggleMuted()
              if (muted) playClick()
            }}
          >
            音效：{muted ? '关' : '开'}
          </button>
        </div>
      </div>
    </header>
  )
}

/** 「刷新也赖不掉」的第一现场：开场就告诉用户，刚才那次刷新已被记进报告。 */
function ResumeNotice() {
  const { resumed, telemetry, clearResumeNotice } = useGame()
  if (!resumed) return null

  return (
    <div
      role="status"
      className="dp-card dp-card--lift glitch-flash mb-5 flex flex-wrap items-center gap-3 p-4"
      style={{ borderColor: 'var(--danger)' }}
    >
      <span className="dp-chip dp-chip--danger">挽留未遂 ×{telemetry.reloadAttempts}</span>
      <button
        type="button"
        className="dp-btn dp-btn--sm dp-btn--ghost ml-auto sm:order-3 sm:ml-0"
        onClick={clearResumeNotice}
      >
        知道了
      </button>
      <p className="dp-lead basis-full sm:order-2 sm:flex-1 sm:basis-auto">
        检测到你想用刷新逃开。很遗憾——<b>进度已自动续上</b>
        ，这次刷新也被记进体检报告了。
      </p>
    </div>
  )
}

function FooterStrip(): ReactNode {
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 lg:px-10">
      <div className="dp-muted flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.6875rem]">
        <span>纯前端 · 零后端 · 零外部 API</span>
        <span aria-hidden="true">/</span>
        <span className="dp-code">{GAME_STORAGE_KEY}</span>
        <span aria-hidden="true">/</span>
        <span>关掉这个标签页，进度就留在你的浏览器里</span>
      </div>
    </footer>
  )
}

export default function App() {
  const { mode, act, xray, muted } = useGame()
  const [quip, setQuip] = useState<TabQuip | null>(null)
  const inElderMode = mode === 'elder'

  /* 主题类挂到 <html>：xray / a11y 可叠加；长辈简易版使用独立浅底样式，不叠暗黑滤镜。 */
  useEffect(() => {
    const root = document.documentElement
    const inXrayAct = !inElderMode && act === 'act3_xray'
    root.classList.toggle('xray-mode', inXrayAct && xray.xrayEnabled)
    root.classList.toggle('a11y-mode', inXrayAct && xray.a11yEnforced)
  }, [inElderMode, act, xray.xrayEnabled, xray.a11yEnforced])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [act, mode])

  /* 音频必须等第一次真实手势才启动，静音开关同步给合成器 */
  useEffect(() => bindAudioUnlock(), [])
  useEffect(() => {
    setMuted(muted)
  }, [muted])

  const reportQuip = useCallback((count: number) => {
    const text =
      count >= 9
        ? `切走 ${count} 次了。好吧你赢了，这条原地刷新计数，绝不挡住下面的按钮。`
        : count >= 5
          ? `切走 ${count} 次了，在测我有没有做上限保护吗？放心，下面的按钮不会再被顶出屏幕了。`
          : count > 1
            ? `切走 ${count} 次了。换标签页也好、换窗口也好，我这边都有日志。`
            : '刚才是不是切走了？换标签页也好、换窗口也好，我这边都有日志。'
    setQuip({ id: Date.now(), text })
  }, [])

  useMetaTraps({
    armed: !inElderMode && (act.startsWith('act2_') || act.startsWith('act3_')),
    onTabReturn: reportQuip,
  })

  if (inElderMode) {
    return <ElderSimpleMode />
  }

  const inAct1 = act.startsWith('act1_')
  const inAct2 = act.startsWith('act2_')
  const inAct3 = act === 'act3_xray'
  const showChrome = !inAct1 && !inAct2

  return (
    <div className="dp-app flex flex-col">
      {/* 第 1 幕演成一台真产品、第 2 幕交给留存引擎接管整屏，
          游戏外壳（进度导轨 / 旁白 / 页脚）只在第 3、4 幕出现。 */}
      {showChrome ? <TopBar /> : null}
      <div className="dp-stage flex-1">
        {inAct1 ? (
          <Act1CommercialUI />
        ) : inAct2 ? (
          <Act2EngineWakeup quip={quip} />
        ) : (
          <main className="mx-auto w-full max-w-6xl px-4 pb-12 pt-6 sm:px-6 lg:px-10">
            <ResumeNotice />
            {inAct3 ? <Act3XRayInspector quip={quip} /> : <Act4ReportAndGood />}
          </main>
        )}
      </div>
      {showChrome ? <FooterStrip /> : null}
    </div>
  )
}
