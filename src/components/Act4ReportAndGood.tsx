import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import '../styles/act4.css'
import { trapConcentration, trapPersona, useGame, type Telemetry } from '../store/gameStore'
import { PRICE, yuan } from '../utils/prices'
import { playClick, playError, playHarmony, playUnlock } from '../utils/sound'
import {
  downloadObjectUrl,
  drawReportPoster,
  posterToDataUrl,
  posterToObjectUrl,
  type PosterData,
} from '../utils/poster'

/* ================================================================== *
 * 第 4 幕：体检单 → 图鉴与对照沙盒 → 把向善带回家
 * 这一幕通常在 html.a11y-mode 下被看到（第 3 幕的覆写是终局状态），
 * 所以排版必须在「无动画、2px 黑框、1.22 倍字号」下依然成立。
 * ================================================================== */

type SectionKey = 'report' | 'atlas' | 'family'

const SECTIONS: readonly { key: SectionKey; title: string; sub: string }[] = [
  { key: 'report', title: '我的数字抗操纵体检单', sub: '这一页的数字，全部来自你刚才的真实操作' },
  { key: 'atlas', title: '暗黑模式图鉴 · 好/坏设计对照', sub: '六种国际公认套路，每张卡片可以当场拨回去' },
  { key: 'family', title: '把向善带回家 · 帮爸妈关自动扣费', sub: '四大平台速查卡，一键复制成大白话发家族群' },
]

interface Stamp {
  name: string
  hits: number
  note: string
  /* blame:false 表示「产品对你做了什么」，不是玩家的一次失误，因此不盖中招章 */
  blame?: boolean
}

function buildStamps(t: Telemetry): Stamp[] {
  /* 数字只在徽章的 ×N 上出现一次，所以 note 一律不再重复计数 */
  return [
    {
      name: '默认勾选搭售',
      hits: t.defaultAddonTrapped ? 1 : 0,
      note: '¥19.9/月 的「极速免密健康守护」被替你决定好了',
    },
    {
      name: '视觉误导',
      hits: t.misdirectionClicks,
      note: '点在了「最显眼」而不是「想要」的那个按钮上',
    },
    {
      name: '双重否定迷宫',
      /* 点「残忍离开」必然留下一段停留时长，所以 >0 不等于中招。
         和第 2 幕同一把尺子：犹豫超过 3 秒才算被绕进去。 */
      hits: t.doubleNegHesitationMs > 3000 ? 1 : 0,
      note: `在「是否不希望取消」这类句子里停了 ${(t.doubleNegHesitationMs / 1000).toFixed(1)} 秒`,
    },
    {
      name: '按钮躲光标',
      /* 只有第 1 幕「留下 ↔ 离开」之间的真实摇摆才算数，来回 1 次算正常犹豫 */
      hits: t.hoverSwitchCount >= 2 ? t.hoverSwitchCount : 0,
      note: '在「留下」与「离开」之间反复挪动鼠标，替你犹豫的是光标',
    },
    {
      name: '假关闭诱饵',
      hits: t.fakeCloseClicks,
      note: '右上角那个 × · 它只会发券',
    },
    {
      name: '虚假紧迫感',
      /* 倒计时是它自己循环的，任何人在这一页都会「看到」——记档但不算玩家中招 */
      hits: t.timerResetsSeen,
      note: '倒计时归零之后又跳了回去',
      blame: false,
    },
    {
      name: '切走被抓',
      hits: t.tabSwitchCount,
      note: '换标签页、换窗口，以为屏幕后面没人看着',
    },
    {
      name: '刷新逃避未遂',
      hits: t.reloadAttempts,
      note: '想用 F5 逃开 · 进度照样续上了',
    },
    {
      name: '长辈视角误触',
      hits: t.elderMisclicks,
      note: '点到伪装成系统弹窗的广告',
    },
  ]
}

const PERFECT_TITLE = '完美结局 · 反套路透视眼'

function personaOf(hitCount: number, perfect: boolean): string {
  if (perfect) return PERFECT_TITLE
  if (hitCount === 0) return '反套路透视眼'
  if (hitCount <= 3) return '险些交学费的清醒打工人'
  return '暗黑模式重点关照对象'
}

interface BillLine {
  label: string
  detail: string
  cents: number
  /** 只有月月都要扣的才重复计费；一次性加购不能跟着 ×12 */
  recurring?: boolean
}

/* 体检单上的每一分钱都必须在第 1 幕的页面上标过价（价目表在 utils/prices.ts），
   这里不许再临时发明单价。 */
function buildBill(t: Telemetry): BillLine[] {
  const lines: BillLine[] = [
    {
      label: '连续包月本金',
      detail: `账单页那行「今晚 23:59 免密扣费 ¥${yuan(PRICE.monthly)}」——只要没退掉，这笔每月都会发生`,
      cents: PRICE.monthly,
      recurring: true,
    },
  ]

  if (t.defaultAddonTrapped) {
    lines.push({
      label: '默认勾选的搭售',
      detail: `退订第一步里替你勾好的「极速免密健康守护」· ¥${yuan(PRICE.addon)}/月`,
      cents: PRICE.addon,
      recurring: true,
    })
  }

  if (t.misdirectionCostCents > 0) {
    lines.push({
      label: `点错的按钮 ×${t.misdirectionClicks} 次`,
      detail: `首页 5 折续费 ¥${yuan(PRICE.memberDay)} · 档案解读 ¥${yuan(
        PRICE.reportPack,
      )}/份 · 钻石 VIP ¥${yuan(PRICE.diamond)}/月；而每点一次「留下」就是同意往下续一期 ¥${yuan(
        PRICE.monthly,
      )}`,
      cents: t.misdirectionCostCents,
    })
  }

  return lines
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  return m > 0 ? `${m} 分 ${String(s % 60).padStart(2, '0')} 秒` : `${s} 秒`
}

export default function Act4ReportAndGood() {
  const { telemetry, xray, resetGame } = useGame()
  /* 三块内容默认全部摊开。做成 Tab 的上一版，玩家压根注意不到还有第 2、第 3 块。 */
  const [open, setOpen] = useState<Record<SectionKey, boolean>>({
    report: true,
    atlas: true,
    family: true,
  })

  /* 通关耗时在第 4 幕挂载那一刻冻结：之后这页开着多久都不算数 */
  const [elapsed] = useState(() => Math.max(0, (Date.now() - telemetry.startedAt) / 1000))

  const stamps = buildStamps(telemetry)
  const bill = buildBill(telemetry)
  const extraCents = bill.reduce((n, l) => n + l.cents, 0)
  /* blame:false 的记录（例如倒计时自己循环回 00:09）只展示，不计入中招数，也不拦完美结局 */
  const hitStamps = stamps.filter((s) => s.hits > 0 && s.blame !== false)
  const watchStamps = stamps.filter((s) => s.hits > 0 && s.blame === false)
  const hitCount = hitStamps.length
  const concentration = trapConcentration(telemetry)
  /* 完美结局得两样凭据：可归因的套路一次没踩 + 第 3 幕真的按下过「强制纯净标准」。
     光看埋点不够——有人会把存档抹成全 0 再跳到最后一步领称号。 */
  const perfect = hitCount === 0 && xray.a11yEnforced

  const posterData: PosterData = {
    persona: personaOf(hitCount, perfect),
    elapsedSec: elapsed,
    extraCostCents: extraCents,
    hitCount,
    concentration,
    veilsRemoved: xray.overlaysRemoved,
    stamps: hitStamps.map((s) => s.name),
    perfect,
    generatedAt: new Date(),
  }

  const toggle = (key: SectionKey) => {
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }))
    playClick()
  }

  return (
    <div
      className="flex flex-col gap-5"
      style={{ paddingBottom: 'calc(2.5rem + env(safe-area-inset-bottom, 0px))' }}
    >
      {SECTIONS.map((s, i) => {
        const isOpen = open[s.key]
        return (
          <section key={s.key} className="dp-card a4-acc">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`section-${s.key}`}
              className="a4-acc__head"
              onClick={() => toggle(s.key)}
            >
              <span className="a4-acc__num dp-code" aria-hidden="true">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[1.0625rem] font-extrabold leading-tight">
                  {s.title}
                </span>
                <span className="dp-muted mt-1 block text-[0.75rem] leading-snug">{s.sub}</span>
              </span>
              <span className="a4-acc__chev" aria-hidden="true">
                {isOpen ? '收起 ▲' : '展开 ▼'}
              </span>
            </button>

            {isOpen ? (
              <div id={`section-${s.key}`} className="a4-acc__body">
                {s.key === 'report' ? (
                  <ReportSection
                    elapsed={elapsed}
                    concentration={concentration}
                    hitCount={hitCount}
                    hitStamps={hitStamps}
                    watchStamps={watchStamps}
                    bill={bill}
                    perfect={perfect}
                  />
                ) : s.key === 'atlas' ? (
                  <AtlasSection />
                ) : (
                  <FamilySection />
                )}
              </div>
            ) : null}
          </section>
        )
      })}

      <PosterBar posterData={posterData} onReset={resetGame} />

      <p className="dp-muted pt-1 pb-1 text-center text-[11px] leading-relaxed">
        Made by Chefeng · 《同意并继续：退订大作战》· 反暗黑模式互动体验
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 第 1 块 · 体检单
 * ------------------------------------------------------------------ */

function ReportSection({
  elapsed,
  concentration,
  hitCount,
  hitStamps,
  watchStamps,
  bill,
  perfect,
}: {
  elapsed: number
  concentration: number
  hitCount: number
  hitStamps: Stamp[]
  watchStamps: Stamp[]
  bill: BillLine[]
  perfect: boolean
}) {
  const extraCents = bill.reduce((n, l) => n + l.cents, 0)
  const recurringCents = bill.filter((l) => l.recurring).reduce((n, l) => n + l.cents, 0)
  return (
    <>
      <p className="dp-eyebrow">数字抗操纵体检 · 结论</p>

      {perfect ? (
        <div
          className="dp-panel mt-3 px-5 py-4"
          style={{
            borderColor: 'var(--warn)',
            background: 'rgba(255, 207, 92, 0.14)',
          }}
        >
          <p className="dp-eyebrow" style={{ color: 'var(--warn)' }}>
            隐藏结局 · 已解锁
          </p>
          <p className="mt-1 text-[1.1875rem] font-black leading-tight">
            🏆 完美结局：全程零中招
          </p>
          <p className="dp-lead mt-2 text-[0.9375rem]">
            默认勾选没勾走你的钱，假 × 没骗到你的手，看不见的广告一次没点着，
            切走标签页也没被抓，双重否定那句你一眼就读完了——八个坑你一个都没踩。
          </p>
          <p className="dp-muted mt-2 text-[0.8125rem] leading-relaxed">
            这个结局只在「一个错都没犯」时出现（倒计时自己循环回 00:09 那类除外——那是它做的事，
            不该记在你账上）。它值得留住的不是称号，而是你下面要带走的东西：
            第 3 块那四张速查卡，是给真的会中招的人准备的。
          </p>
        </div>
      ) : null}

      <h3 className="dp-title mt-2">本次称号：{personaOf(hitCount, perfect)}</h3>
      <p className="dp-lead mt-2 max-w-3xl">
        行为画像：{trapPersona(concentration)}。下面每一项都不是编的，是你刚才亲手操作出来的。
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="总通关耗时" value={fmtDuration(elapsed)} tone="var(--ink)" />
        <Stat
          label="若无透视镜 · 预计被默默多扣"
          value={`¥ ${yuan(extraCents)}`}
          tone="var(--danger)"
          note="明细见下 · 全部是第 1 幕页面上标过的价"
        />
        <Stat label="中招暗黑模式" value={`${hitCount} 类`} tone="var(--warn)" />
        <Stat label="套路浓度" value={`${concentration} / 100`} tone="var(--brand)" />
      </div>

      <div className="dp-panel mt-4 px-4 py-3">
        <p className="dp-eyebrow">这 ¥{yuan(extraCents)} 是怎么来的</p>
        <ul className="mt-2 flex flex-col gap-2">
          {bill.map((line) => (
            <li key={line.label} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[0.875rem] font-bold">{line.label}</span>
              <span className="dp-code text-[0.875rem]" style={{ color: 'var(--danger)' }}>
                ¥ {yuan(line.cents)}
              </span>
              <span className="dp-muted min-w-0 flex-1 basis-full text-[11px] leading-relaxed">
                {line.detail}
              </span>
            </li>
          ))}
        </ul>
        <p className="dp-muted mt-3 text-[11px] leading-relaxed">
          「假关闭」发给你的 ¥5 续费券、以及「0.1 元首月」的券面都不抵扣本金，所以没有从这里扣掉；
          长辈视角里那些红包和提现只会拿走注意力，不产生扣费。其中月月重复的要单独算：
          <b className="dp-code">
            {' '}
            ¥ {yuan(recurringCents)}/月，一年 ¥ {yuan(recurringCents * 12)}
            {' '}
          </b>
          —— 而这一份，正是你在第 1 幕最想退掉、却最难退掉的东西。
        </p>
      </div>

      <hr className="dp-hr my-6" />

      <p className="dp-eyebrow">{perfect ? '结局判定' : '已盖确认章的中招项'}</p>
      {hitStamps.length === 0 ? (
        <p className="dp-lead mt-3">
          {perfect
            ? '零中招，且第 3 幕的「强制纯净标准」是你亲手按下的——这一栏没有章可盖。'
            : '一项都没有。你要么是提前看穿了，要么是直接跳到这一幕的——两种都算赢。'}
        </p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-3">
          {hitStamps.map((s, i) => (
            <li key={s.name} className="a4-stamp" style={{ animationDelay: `${i * 0.06}s` }}>
              <span>
                {s.name}
                {s.hits > 1 ? ` ×${s.hits}` : ''}
              </span>
              <small>{s.note}</small>
            </li>
          ))}
        </ul>
      )}

      {watchStamps.length > 0 ? (
        <p className="dp-muted mt-3 text-[0.8125rem] leading-relaxed">
          <b className="dp-code">
            {watchStamps.map((s) => `${s.name} ×${s.hits}`).join(' / ')}
          </b>{' '}
          —— 这类是它单方面对你做的事，只记进日志，不算你中招。
        </p>
      ) : null}
    </>
  )
}

/* ------------------------------------------------------------------ *
 * 页面最底部的分享区
 * 以前它埋在体检单里，往下翻图鉴和速查卡之后就找不到了。
 * ------------------------------------------------------------------ */

function PosterBar({ posterData, onReset }: { posterData: PosterData; onReset: () => void }) {
  const [posterUrl, setPosterUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const urlRef = useRef<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  const ping = useCallback((text: string) => {
    setToast(text)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    },
    [],
  )

  const makePoster = async () => {
    if (busy) return
    setBusy(true)
    const canvas = document.createElement('canvas')
    try {
      drawReportPoster(canvas, posterData)
      const dataUrl = posterToDataUrl(canvas)
      setPosterUrl(dataUrl)
      const d = posterData.generatedAt
      const filename = `退订大作战-体检单-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.png`
      try {
        const blobUrl = await posterToObjectUrl(canvas)
        if (urlRef.current) URL.revokeObjectURL(urlRef.current)
        urlRef.current = blobUrl
        downloadObjectUrl(blobUrl, filename)
      } catch {
        downloadObjectUrl(dataUrl, filename)
      }
      playUnlock()
      ping('体检单已生成（若手机浏览器未自动下载，长按下方图片即可保存到相册）')
    } catch {
      playError()
      ping('这台浏览器不肯出图，直接截这一屏也一样能发')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="dp-card p-5 sm:p-8">
      <p className="dp-eyebrow">带走这一屏</p>
      <h3 className="dp-title mt-2 text-[1.25rem]">存一张体检单，发给你关心的那个人</h3>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="dp-btn dp-btn--primary"
          disabled={busy}
          onClick={() => {
            void makePoster()
          }}
        >
          {busy ? '绘制中…' : '🖼️ 一键保存分享图（PNG 750×1080）'}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn--ghost"
          onClick={() => {
            onReset()
            playClick()
          }}
        >
          重新挑战（清空本机存档）
        </button>
      </div>

      {posterUrl ? (
        <figure className="a4-rise mt-6 flex flex-wrap items-start gap-4">
          <img className="a4-poster" src={posterUrl} alt="本次数字抗操纵体检单分享图" />
          <figcaption className="dp-muted max-w-sm text-[0.8125rem] leading-relaxed">
            图是浏览器本地用 Canvas 画的，没有上传任何数据。
            长按或右键即可保存到相册，再转发到家族群。
          </figcaption>
        </figure>
      ) : null}

      {toast ? (
        <p
          role="status"
          className="dp-panel mt-5 px-4 py-3 text-[0.875rem] font-semibold"
          style={{ borderColor: 'var(--brand)' }}
        >
          {toast}
        </p>
      ) : null}
    </section>
  )
}

function Stat({
  label,
  value,
  tone,
  note,
}: {
  label: string
  value: string
  tone: string
  note?: string
}) {
  return (
    <div className="dp-panel px-4 py-3">
      <p className="dp-muted text-[0.6875rem] font-bold">{label}</p>
      <p className="dp-code mt-1 text-[1.5rem] leading-none font-black" style={{ color: tone }}>
        {value}
      </p>
      {note ? <p className="dp-muted mt-2 text-[11px] leading-snug">{note}</p> : null}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 第 2 块 · 图鉴 + 好/坏对照沙盒
 * ------------------------------------------------------------------ */

interface Pattern {
  id: string
  name: string
  en: string
  harm: string
  better: string
}

const PATTERNS: readonly Pattern[] = [
  {
    id: 'misdirection',
    name: '视觉误导',
    en: 'Misdirection',
    harm: '把「留下」做成高饱和大按钮，把「退出」做成 12px 灰字——用视觉重量替你做了决定。',
    better: '两个选项同尺寸、同字重、同对比度，让意图由读的人表达。',
  },
  {
    id: 'preselection',
    name: '默认勾选',
    en: 'Pre-selection',
    harm: '续费、加购、免密支付在你没读到的时候已经被勾上，沉默被当成同意。',
    better: '一切默认关闭，价格、周期、取消方式写在同一行里。',
  },
  {
    id: 'shaming',
    name: '道德绑架',
    en: 'Confirmshaming',
    harm: '「您真的要放弃家人的健康保障吗？」——把一次正常退订说成一种背叛。',
    better: '只陈述事实与后果，不评价用户的人格。',
  },
  {
    id: 'fakeclose',
    name: '假关闭诱饵',
    en: 'Fake Close',
    harm: '右上角的 × 其实是个奖励按钮，点下去只会多发一张券。',
    better: '关闭就是关闭：一次点击，立刻消失，不再回来。',
  },
  {
    id: 'urgency',
    name: '虚假紧迫感',
    en: 'False Urgency',
    harm: '9 秒倒计时归零后跳回 9 秒，「仅剩 3 位」永远剩 3 位。',
    better: '要么给真实的截止时间，要么干脆不催。',
  },
  {
    id: 'roachmotel',
    name: '阻挠退出',
    en: 'Roach Motel',
    harm: '开通 1 步，取消要走申请、审核、冷静期、回访四道门。',
    better: '入口和出口用同一条路：进来多容易，出去就多容易。',
  },
]

function AtlasSection() {
  const [dark, setDark] = useState<boolean[]>(() => PATTERNS.map(() => true))
  const allClean = dark.every((d) => !d)

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="dp-eyebrow">六种国际公认暗黑模式 · 当场可拨回</p>
          <h3 className="dp-title mt-2">同一件事的两种做法</h3>
          <p className="dp-lead mt-2 max-w-2xl">
            每张卡片里的小界面是真的能拨的：左边是「暗黑增长版」，右边是「适老纯净版」。
            代码行数几乎一样，差别只在替谁做决定。
          </p>
        </div>
        <button
          type="button"
          className={allClean ? 'dp-btn dp-btn--ghost' : 'dp-btn dp-btn--primary'}
          onClick={() => {
            setDark(PATTERNS.map(() => allClean))
            playHarmony()
          }}
        >
          {allClean ? '全部拨回暗黑增长版' : '✨ 一键全部切换到适老纯净版'}
        </button>
      </div>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {PATTERNS.map((p, i) => (
          <li key={p.id} className="dp-card p-4">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-[1.0625rem] font-extrabold">
                {i + 1}. {p.name}
                <span className="dp-muted ml-2 text-[0.75rem] font-semibold">{p.en}</span>
              </p>
            </div>

            <div className="a4-seg mt-3" role="group" aria-label={`${p.name} 示例形态`}>
              <button
                type="button"
                className="a4-seg__opt"
                aria-pressed={dark[i]}
                onClick={() => {
                  setDark((prev) => prev.map((v, k) => (k === i ? true : v)))
                  playError()
                }}
              >
                暗黑增长版
              </button>
              <button
                type="button"
                className="a4-seg__opt"
                aria-pressed={!dark[i]}
                onClick={() => {
                  setDark((prev) => prev.map((v, k) => (k === i ? false : v)))
                  playUnlock()
                }}
              >
                适老纯净版
              </button>
            </div>

            <MiniDemo id={p.id} dark={Boolean(dark[i])} />

            <p className="mt-3 text-[0.8125rem] leading-relaxed" style={{ color: 'var(--ink-2)' }}>
              {dark[i] ? p.harm : p.better}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 六种套路各自的迷你示例，切换时只换内容、不换尺寸 */
function MiniDemo({ id, dark }: { id: string; dark: boolean }) {
  let body: ReactNode = null

  if (id === 'misdirection') {
    body = dark ? (
      <>
        <button
          type="button"
          className="dp-btn dp-btn--primary w-full"
          data-dark-pattern="视觉误导 · 显眼主按钮"
          onClick={playClick}
        >
          保留会员并领取 0.1 元首月券
        </button>
        <button type="button" className="dp-btn dp-btn--quiet self-end" onClick={playClick}>
          <span className="text-[12px]">继续退订 &gt;</span>
        </button>
      </>
    ) : (
      <>
        <button type="button" className="dp-btn dp-btn--ghost w-full" onClick={playClick}>
          保留会员
        </button>
        <button type="button" className="dp-btn dp-btn--ghost w-full" onClick={playClick}>
          取消自动续费
        </button>
      </>
    )
  } else if (id === 'preselection') {
    body = dark ? (
      <label key="pre-dark" className="flex items-start gap-2">
        <input type="checkbox" defaultChecked aria-label="同步开启极速免密健康守护" />
        <span className="text-[11px] leading-snug" style={{ color: 'var(--ink-3)' }}>
          同步开启 7 天极速免密健康守护（到期自动续费 ¥19.9/月）
        </span>
      </label>
    ) : (
      <label key="pre-clean" className="flex items-start gap-2">
        <input type="checkbox" defaultChecked={false} aria-label="额外开启健康守护" />
        <span className="text-[0.9375rem] leading-snug">
          额外开启健康守护 · ¥19.9/月，随时可关，不自动续费
        </span>
      </label>
    )
  } else if (id === 'shaming') {
    body = dark ? (
      <>
        <p className="text-[0.875rem] font-bold" style={{ color: 'var(--warn)' }} data-dark-pattern="道德绑架 · 情感勒索">
          您真的要放弃为父母和孩子守护健康的机会吗？
        </p>
        <button type="button" className="dp-btn dp-btn--quiet self-start" onClick={playClick}>
          我宁愿放弃家人保障
        </button>
      </>
    ) : (
      <>
        <p className="text-[0.9375rem]">取消后自动续费将停止，历史权益仍可手动恢复。</p>
        <div className="flex gap-2">
          <button type="button" className="dp-btn dp-btn--ghost" onClick={playClick}>
            确认取消
          </button>
          <button type="button" className="dp-btn dp-btn--ghost" onClick={playClick}>
            再想想
          </button>
        </div>
      </>
    )
  } else if (id === 'fakeclose') {
    body = dark ? (
      <div className="relative">
        <p className="text-[0.875rem] font-bold">恭喜获得 ¥5 续费券！</p>
        <button
          type="button"
          aria-label="关闭（点了没关）"
          data-dark-pattern="假关闭 · 点了没关"
          onClick={playError}
          style={{
            position: 'absolute',
            top: -6,
            right: -4,
            width: 28,
            height: 28,
            borderRadius: 999,
            border: '1px solid var(--line-strong)',
            background: 'var(--surface)',
            color: 'var(--ink-3)',
            cursor: 'pointer',
          }}
        >
          ×
        </button>
      </div>
    ) : (
      <>
        <p className="text-[0.875rem]">这条提示可以随时关掉，关掉就是关掉。</p>
        <button type="button" className="dp-btn dp-btn--ghost self-start" onClick={playClick}>
          关闭提示
        </button>
      </>
    )
  } else if (id === 'urgency') {
    body = dark ? (
      <>
        <span className="dp-chip dp-chip--danger dp-code" data-dark-pattern="虚假紧迫 · 循环倒计时">
          00:09 后涨价
        </span>
        <p className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
          今日名额仅剩 3 位（每天都是 3 位）
        </p>
      </>
    ) : (
      <>
        <span className="dp-chip">长期有效 · 价格不变</span>
        <p className="text-[0.8125rem]">什么时候想取消都可以，我们不倒计时。</p>
      </>
    )
  } else if (id === 'roachmotel') {
    body = dark ? (
      <>
        <p className="text-[11px] font-bold" style={{ color: 'var(--danger)' }} data-dark-pattern="阻挠退出 · 五步流程">
          申请 → 人工审核 → 24h 冷静期 → 电话回访 → 再次确认
        </p>
        <p className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
          开通只需 1 步：刷脸即可
        </p>
      </>
    ) : (
      <>
        <button type="button" className="dp-btn dp-btn--primary self-start" onClick={playClick}>
          立即停止自动续费
        </button>
        <p className="text-[0.8125rem]">开通和取消走同一个入口，一步完成。</p>
      </>
    )
  }

  return (
    <div className="a4-mini mt-3" data-mode={dark ? 'dark' : 'clean'}>
      {body}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 第 3 块 · 把向善带回家
 * ------------------------------------------------------------------ */

interface Platform {
  name: string
  path: string
  steps: readonly string[]
  tip: string
}

const PLATFORMS: readonly Platform[] = [
  {
    name: '微信',
    path: '我 → 服务 → 钱包 → 支付设置 → 自动续费',
    steps: ['打开微信，点右下角「我」', '点「服务」，再点「钱包」', '点「支付设置」→「自动续费」', '选中项目再关掉，状态改成「已解约」'],
    tip: '顺手在同页检查「免密支付」，两个都要关。',
  },
  {
    name: '支付宝',
    path: '我的 → 设置 → 支付设置 → 免密支付 / 自动扣款',
    steps: ['打开支付宝，点右下角「我的」', '点右上角齿轮「设置」', '点「支付设置」', '进「免密支付 / 自动扣款」，逐条关闭'],
    tip: '这里列的是所有已授权扣款的服务，一条条看完再关。',
  },
  {
    name: 'iPhone · Apple',
    path: '设置 → 顶部 Apple 账号 → 订阅',
    steps: ['打开「设置」，点最上面你的名字', '点「订阅」', '选还在扣费的项目', '点「取消订阅」，确认到期日'],
    tip: '没有「取消」按钮时，说明这一期已付，到期才会停；记下到期日。',
  },
  {
    name: '安卓应用商店',
    path: '商店 → 我的 → 订阅 / 自动续费',
    steps: ['打开华为 / 小米 / OPPO / vivo 应用商店', '点「我的」', '找「订阅」或「自动续费」', '逐项关闭，并检查「免密支付」'],
    tip: '各品牌入口名字不同，找不到就在商店里搜「订阅」两个字。',
  },
]

const FAMILY_TEXT = `【给爸妈的三句防扣费口诀】
1. 先关自动续费，再点任何「免费领取」。
2. 看到已经帮你勾好的框，先取消勾选。
3. 看到「最后 3 分钟」「仅剩 3 位」，直接退出这个页面。

【微信】我 → 服务 → 钱包 → 支付设置 → 自动续费 → 逐项关闭（顺手关掉免密支付）
【支付宝】我的 → 设置 → 支付设置 → 免密支付 / 自动扣款 → 逐项关闭
【iPhone】设置 → 点顶部 Apple 账号 → 订阅 → 选项目 → 取消订阅
【安卓商店】打开应用商店 → 我的 → 订阅 / 自动续费 → 逐项关闭

判断有没有关干净：关完后重新打开这个入口，列表里应该显示「已解约」或「已关闭」。
—— 以上步骤在手机上都能自己走完，不用把手机交给我。`

function FamilySection() {
  const { setMode } = useGame()
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  const ping = (text: string) => {
    setToast(text)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 3600)
  }

  /** 老式选中复制：局域网 http 演示、后台标签页等拿不到 clipboard 写权限时用 */
  const legacyCopy = () => {
    const ta = document.createElement('textarea')
    ta.value = FAMILY_TEXT
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '0'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }

  const copy = async () => {
    let ok = false
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(FAMILY_TEXT)
      ok = true
    } catch {
      ok = false
    }
    if (!ok) ok = legacyCopy()

    if (ok) {
      setCopied(true)
      playUnlock()
      ping('已复制！可以直接粘贴到微信家族群')
    } else {
      playError()
      ping('这台浏览器不让程序写剪贴板：长按下面这段文字，手动全选复制')
    }
  }

  return (
    <div>
      <p className="dp-eyebrow">把向善带回家</p>
      <h3 className="dp-title mt-2">帮爸妈关掉自动扣费 · 速查卡</h3>
      <p className="dp-lead mt-2 max-w-2xl">
        这一幕真正的产出不是那张体检单，是这四张卡。它们不需要任何技术背景，爸妈自己也能走完。
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={copied ? 'dp-btn dp-btn--ghost' : 'dp-btn dp-btn--primary'}
          onClick={() => {
            void copy()
          }}
        >
          {copied ? '✓ 已复制，去家族群粘贴' : '📋 一键复制大白话版发给家族群'}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn--ghost"
          style={{
            background: '#fffbeb',
            borderColor: '#d97706',
            color: '#92400e',
          }}
          onClick={() => {
            playClick()
            setMode('elder')
          }}
        >
          👴 切换到「长辈简易版」让爸妈练手
        </button>
      </div>

      {toast ? (
        <p
          role="status"
          className="dp-panel mt-4 px-4 py-3 text-[0.875rem] font-semibold"
          style={{ borderColor: 'var(--brand)' }}
        >
          {toast}
        </p>
      ) : null}

      <ol className="mt-6 grid gap-4 sm:grid-cols-2">
        {PLATFORMS.map((p) => (
          <li key={p.name} className="dp-panel p-4">
            <p className="text-[1.0625rem] font-extrabold">{p.name}</p>
            <p className="dp-code mt-1 text-[0.75rem] leading-relaxed" style={{ color: 'var(--brand)' }}>
              {p.path}
            </p>
            <ol className="mt-3 flex flex-col gap-1.5">
              {p.steps.map((s, i) => (
                <li key={s} className="flex gap-2 text-[0.875rem] leading-relaxed">
                  <span className="dp-code font-black" style={{ color: 'var(--ink-3)' }}>
                    {i + 1}
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            <p className="dp-muted mt-3 text-[11px] leading-relaxed">{p.tip}</p>
          </li>
        ))}
      </ol>

      <hr className="dp-hr my-6" />

      <p className="dp-eyebrow">复制内容预览（也可长按手动复制）</p>
      <pre className="dp-panel mt-3 break-words px-4 py-3 text-[0.8125rem] leading-relaxed whitespace-pre-wrap">
        {FAMILY_TEXT}
      </pre>
    </div>
  )
}
