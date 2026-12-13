import { useCallback, useEffect, useRef, useState } from 'react'
import '../styles/elderSimple.css'
import { useGame } from '../store/gameStore'
import {
  downloadObjectUrl,
  drawElderDiploma,
  posterToDataUrl,
  posterToObjectUrl,
} from '../utils/poster'
import { playClick, playError, playHarmony, playUnlock } from '../utils/sound'
import { isSpeechSupported, speakZh, stopSpeech } from '../utils/speech'

/* ================================================================== *
 * 长辈防坑简易版 · 3 关陪练 + 大字防扣费速查卡 + 暖色毕业证
 *
 * 设计原则：
 *   1. 去代码黑话、去黑屏闪烁恐吓、无倒计时催促、按钮不逃跑；
 *   2. 18px+ 大字高对比、54px 大按钮，随时有「点我看提示」与语音朗读；
 *   3. 点错不扣分不嘲讽，当场用大白话拆穿套路，点对后马上给出一句口诀；
 *   4. 和标准版完全隔离，随时一键返回标准版且不丢原有进度；支持 ?mode=elder 直达。
 * ================================================================== */

type Stage = 1 | 2 | 3 | 4

interface Feedback {
  kind: 'warn' | 'ok'
  title: string
  body: string
}

const STAGE_TABS: readonly { id: Stage; num: string; label: string }[] = [
  { id: 1, num: '第 1 关', label: '取消打勾' },
  { id: 2, num: '第 2 关', label: '认出假×' },
  { id: 3, num: '第 3 关', label: '识破绕弯' },
  { id: 4, num: '防坑卡', label: '毕业指南' },
]

const MNEMONICS = [
  '先关自动续费，再点任何「免费领」「送福利」。',
  '看到提前帮您打好勾的小框，先把勾取消掉。',
  '看到「仅剩几秒」「不留就亏了」，直接退出来，别信！',
] as const

const PLATFORMS = [
  {
    name: '微信 · 关闭自动续费',
    steps: [
      '打开微信，点右下角「我」',
      '点「服务」，再点「钱包」',
      '点「支付设置」→「自动续费」',
      '点不需要的项目 →「关闭扣费服务」，顺手检查同页的「免密支付」',
    ],
  },
  {
    name: '支付宝 · 关闭自动扣款',
    steps: [
      '打开支付宝，点右下角「我的」',
      '点右上角小齿轮「设置」',
      '点「支付设置」→「免密支付 / 自动扣款」',
      '逐条看一遍，不需要的点进去关闭授权',
    ],
  },
  {
    name: '苹果手机 · iPhone 订阅',
    steps: [
      '打开手机桌面「设置」',
      '点最上面您的头像和名字',
      '点「订阅」，找到还在扣费的项目',
      '点「取消订阅」确认（到期后就不会再扣费）',
    ],
  },
  {
    name: '安卓手机 · 应用商店',
    steps: [
      '打开华为 / 小米 / OPPO / vivo 应用商店',
      '点右下角「我的」',
      '找到「订阅管理」或「自动续费」',
      '逐项关闭，找不到就在商店顶部搜「订阅」两个字',
    ],
  },
] as const

const FAMILY_SHARE_TEXT = `【给家人的三句手机防扣费口诀】
1. 先关自动续费，再点任何「免费领」「送福利」。
2. 看到提前帮您打好勾的小框，先把勾取消掉。
3. 看到「仅剩几秒」「不留就亏了」，直接退出，别信！

【微信】我 → 服务 → 钱包 → 支付设置 → 自动续费（顺手关免密支付）
【支付宝】我的 → 设置 → 支付设置 → 免密支付 / 自动扣款 → 逐项关闭
【苹果手机】设置 → 最上面头像 → 订阅 → 选项目 → 取消订阅
【安卓手机】应用商店 → 我的 → 订阅 / 自动续费 → 逐项关闭

关完再点开看一眼，显示「已关闭」或「已解约」就彻底放心啦！`

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 回退到老式 execCommand */
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  return ok
}

export default function ElderSimpleMode() {
  const { setMode } = useGame()
  const [stage, setStage] = useState<Stage>(1)
  const [cleared, setCleared] = useState<Record<1 | 2 | 3, boolean>>({ 1: false, 2: false, 3: false })
  const [trapsExplored, setTrapsExplored] = useState(0)

  /* 每一关的局部状态 */
  const [addonChecked, setAddonChecked] = useState(true)
  const [translated, setTranslated] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [speaking, setSpeaking] = useState(false)

  /* 毕业证与复制提示 */
  const [diplomaUrl, setDiplomaUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [guideToast, setGuideToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const speechReady = isSpeechSupported()

  const pingGuide = useCallback((msg: string) => {
    setGuideToast(msg)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setGuideToast(null), 4000)
  }, [])

  useEffect(
    () => () => {
      stopSpeech()
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    [],
  )

  const goStage = useCallback((next: Stage) => {
    stopSpeech()
    setSpeaking(false)
    setStage(next)
    setFeedback(null)
    setShowHint(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const readCurrentAloud = () => {
    if (!speechReady) return
    if (speaking) {
      stopSpeech()
      setSpeaking(false)
      return
    }
    const text = buildVoiceScript(stage, feedback, addonChecked)
    setSpeaking(true)
    const ok = speakZh(text, () => setSpeaking(false))
    if (!ok) setSpeaking(false)
  }

  const readFeedbackAloud = (fb: Feedback) => {
    if (!speechReady) return
    setSpeaking(true)
    const ok = speakZh(`${fb.title}。${fb.body}`, () => setSpeaking(false))
    if (!ok) setSpeaking(false)
  }

  const reportTrap = (title: string, body: string) => {
    playError()
    setTrapsExplored((n) => n + 1)
    setFeedback({ kind: 'warn', title, body })
    window.setTimeout(() => {
      feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 60)
  }

  const passLevel = (lv: 1 | 2 | 3, title: string, body: string) => {
    playUnlock()
    setCleared((prev) => ({ ...prev, [lv]: true }))
    setFeedback({ kind: 'ok', title, body })
    window.setTimeout(() => {
      feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 60)
  }

  const restartPractice = () => {
    stopSpeech()
    setSpeaking(false)
    setCleared({ 1: false, 2: false, 3: false })
    setTrapsExplored(0)
    setAddonChecked(true)
    setTranslated(false)
    setShowHint(false)
    setFeedback(null)
    setStage(1)
    playClick()
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const makeDiploma = async () => {
    const canvas = document.createElement('canvas')
    try {
      drawElderDiploma(canvas, { trapsExplored, generatedAt: new Date() })
      const dataUrl = posterToDataUrl(canvas)
      setDiplomaUrl(dataUrl)
      playHarmony()

      const d = new Date()
      const filename = `防坑毕业证-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.png`
      try {
        const blobUrl = await posterToObjectUrl(canvas)
        downloadObjectUrl(blobUrl, filename)
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000)
      } catch {
        downloadObjectUrl(dataUrl, filename)
      }
      pingGuide('毕业证已生成！若手机浏览器未自动下载，长按下方图片即可保存到相册')
    } catch {
      playError()
      pingGuide('当前浏览器不支持出图，直接手机截屏也可以发给家人哦')
    }
  }

  const copyGuideText = async () => {
    const ok = await copyText(FAMILY_SHARE_TEXT)
    if (ok) {
      setCopied(true)
      playUnlock()
      pingGuide('已复制！打开微信家族群，长按输入框点「粘贴」就能发出去')
    } else {
      playError()
      pingGuide('请直接截屏发给家人，或者长按下面文字手动复制')
    }
  }

  const copyElderLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?mode=elder`
    const ok = await copyText(url)
    if (ok) {
      playUnlock()
      pingGuide('已复制「长辈简易版」直达链接！发到家族群，爸妈点开就是大字版')
    } else {
      playError()
      pingGuide(`请手动分享链接：${url}`)
    }
  }

  return (
    <div className="es-root flex flex-col">
      {/* 顶部大字导航栏：语音朗读 + 一键返回标准版 */}
      <header className="es-header" style={{ paddingTop: 'var(--dp-safe-top, 0px)' }}>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[1.125rem] leading-tight font-black text-[#0f172a] sm:text-[1.25rem]">
                长辈防坑版
              </p>
              <p className="mt-0.5 truncate text-[0.75rem] font-semibold text-[#475569] sm:text-[0.8125rem]">
                大字清晰 · 不扣真钱
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {speechReady ? (
                <button
                  type="button"
                  className={
                    'es-btn es-btn--sm whitespace-nowrap ' +
                    (speaking ? 'es-btn--green' : 'es-btn--amber')
                  }
                  style={{ padding: '0.4rem 0.65rem', fontSize: '0.875rem' }}
                  onClick={readCurrentAloud}
                >
                  {speaking ? '⏹ 停读' : '🔊 读给我听'}
                </button>
              ) : null}
              <button
                type="button"
                className="es-btn es-btn--sm es-btn--outline whitespace-nowrap"
                style={{ padding: '0.4rem 0.65rem', fontSize: '0.875rem' }}
                onClick={() => {
                  stopSpeech()
                  playClick()
                  setMode('standard')
                }}
              >
                标准版
              </button>
            </div>
          </div>

          <nav aria-label="练习关卡进度" className="grid grid-cols-4 gap-1.5">
            {STAGE_TABS.map((t) => {
              const isNow = stage === t.id
              const isDone = t.id !== 4 && cleared[t.id]
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-current={isNow ? 'step' : undefined}
                  className={
                    'es-step-tab ' +
                    (isNow ? 'es-step-tab--now' : isDone ? 'es-step-tab--done' : '')
                  }
                  onClick={() => {
                    playClick()
                    goStage(t.id)
                  }}
                >
                  <span>{isDone ? `✓ ${t.num}` : t.num}</span>
                  <span className="mt-0.5 text-[0.75rem] opacity-90">{t.label}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      {/* 主体内容区：单列宽敞排版，零嵌套滚动 */}
      <main
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 pt-5"
        style={{ paddingBottom: 'calc(2.5rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {stage === 1 ? (
          <LevelOne
            addonChecked={addonChecked}
            cleared={cleared[1]}
            showHint={showHint}
            feedback={feedback}
            feedbackRef={feedbackRef}
            speechReady={speechReady}
            onToggleAddon={() => {
              playClick()
              setAddonChecked((v) => !v)
              if (addonChecked) {
                setFeedback({
                  kind: 'ok',
                  title: '好样的！已经把偷偷打好的勾去掉了',
                  body: '接下来再点下面「不用了，取消自动续费」，这关就过啦！',
                })
              }
            }}
            onClickBait={() =>
              reportTrap(
                '哎呀，差点点成继续扣钱！',
                '这个蓝色大按钮看着最显眼，但点了其实是「继续留着会员扣钱」。很多软件故意把花钱的按钮做很大，把真正的「退订」藏在下面不太显眼的地方。',
              )
            }
            onClickRealExit={() => {
              if (addonChecked) {
                reportTrap(
                  '找对入口啦！但先别急——',
                  '上面还有一行「健康守护包」是软件偷偷提前打好勾的，不取消的话下个月会多扣 ¥19.9！先点一下上面那个蓝色方框把勾去掉，再点退订吧。',
                )
                return
              }
              passLevel(
                1,
                '✅ 第 1 关过关！眼力真准！',
                '记住这条防坑经验：点「取消」之前，先扫一眼有没有偷偷打好勾的小框；真正退订的字通常比较小，别被大按钮带偏。',
              )
            }}
            onToggleHint={() => {
              playClick()
              setShowHint((v) => !v)
            }}
            onReadFeedback={readFeedbackAloud}
            onNext={() => {
              playClick()
              goStage(2)
            }}
          />
        ) : stage === 2 ? (
          <LevelTwo
            cleared={cleared[2]}
            showHint={showHint}
            feedback={feedback}
            feedbackRef={feedbackRef}
            speechReady={speechReady}
            onFakeClose={() =>
              reportTrap(
                '哎呀，右上角那个 × 是假的！',
                '很多流氓广告故意在右上角画一个假关闭 ×，您以为点它能关掉，结果反而跳转到扣费或领券页面。遇到这种弹窗，往下看找写着字的「退出」，或直接按手机返回键！',
              )
            }
            onFakeReward={() =>
              reportTrap(
                '天上不会掉免费红包哦！',
                '这种写着「免费领 88 元」「立即提现」「仅剩 9 秒」的亮黄色大按钮，点进去十有八九会诱导开通免密扣费。千万别手快去点，看最下面找退出！',
              )
            }
            onRealExit={() =>
              passLevel(
                2,
                '✅ 第 2 关过关！没被假红包骗到！',
                '记住这条防坑经验：凡是冒出来「倒计时催您领红包、提现」的页面，不要点中间大按钮，也小心右上角的假 ×，直接找最下面的退出或返回手机桌面。',
              )
            }
            onToggleHint={() => {
              playClick()
              setShowHint((v) => !v)
            }}
            onReadFeedback={readFeedbackAloud}
            onNext={() => {
              playClick()
              goStage(3)
            }}
          />
        ) : stage === 3 ? (
          <LevelThree
            cleared={cleared[3]}
            translated={translated}
            showHint={showHint}
            feedback={feedback}
            feedbackRef={feedbackRef}
            speechReady={speechReady}
            onToggleTranslate={() => {
              playClick()
              setTranslated((v) => !v)
            }}
            onClickStay={() =>
              reportTrap(
                '差点被「吓唬人」的话唬住啦！',
                '软件故意说「停掉家人保障」让您心里发慌，其实是吓唬人让您继续交钱。正常取消手机会员，完全不会影响去医院挂号看病，放心点下面的「确认取消」！',
              )
            }
            onClickCancel={() =>
              passLevel(
                3,
                '✅ 第 3 关过关！三关全部通关！',
                '记住这条防坑经验：凡是说话绕来绕去（像「不放弃拒绝取消」），或者拿家人健康吓唬人的弹窗，都是在拦着您退订，冷静选「确认取消」就对了！',
              )
            }
            onToggleHint={() => {
              playClick()
              setShowHint((v) => !v)
            }}
            onReadFeedback={readFeedbackAloud}
            onNext={() => {
              playHarmony()
              goStage(4)
            }}
          />
        ) : (
          <GraduationGuide
            trapsExplored={trapsExplored}
            diplomaUrl={diplomaUrl}
            copied={copied}
            toast={guideToast}
            onMakeDiploma={() => void makeDiploma()}
            onCopyGuide={() => void copyGuideText()}
            onCopyElderLink={() => void copyElderLink()}
            onRestart={restartPractice}
            onBackStandard={() => {
              stopSpeech()
              playClick()
              setMode('standard')
            }}
          />
        )}
      </main>
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 公共反馈卡 + 提示条
 * ------------------------------------------------------------------ */

function FeedbackBox({
  feedback,
  boxRef,
  speechReady,
  onRead,
  nextLabel,
  onNext,
}: {
  feedback: Feedback
  boxRef: React.RefObject<HTMLDivElement | null>
  speechReady: boolean
  onRead: (fb: Feedback) => void
  nextLabel?: string
  onNext?: () => void
}) {
  const isOk = feedback.kind === 'ok'
  return (
    <div
      ref={boxRef}
      role="status"
      aria-live="polite"
      className="rounded-2xl border-2 p-4 sm:p-5"
      style={{
        background: isOk ? '#f0fdf4' : '#fff7ed',
        borderColor: isOk ? '#15803d' : '#ea580c',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className="text-[1.1875rem] leading-snug font-black"
          style={{ color: isOk ? '#14532d' : '#9a3412' }}
        >
          {feedback.title}
        </p>
        {speechReady ? (
          <button
            type="button"
            className="es-btn es-btn--sm es-btn--outline"
            onClick={() => onRead(feedback)}
          >
            🔊 听这条讲解
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-[1.0625rem] leading-relaxed font-semibold text-[#1e293b]">
        {feedback.body}
      </p>
      {isOk && nextLabel && onNext ? (
        <button type="button" className="es-btn es-btn--green mt-4 w-full" onClick={onNext}>
          {nextLabel}
        </button>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * 第 1 关：躲开默认打勾和大字诱饵
 * ------------------------------------------------------------------ */

function LevelOne({
  addonChecked,
  cleared,
  showHint,
  feedback,
  feedbackRef,
  speechReady,
  onToggleAddon,
  onClickBait,
  onClickRealExit,
  onToggleHint,
  onReadFeedback,
  onNext,
}: {
  addonChecked: boolean
  cleared: boolean
  showHint: boolean
  feedback: Feedback | null
  feedbackRef: React.RefObject<HTMLDivElement | null>
  speechReady: boolean
  onToggleAddon: () => void
  onClickBait: () => void
  onClickRealExit: () => void
  onToggleHint: () => void
  onReadFeedback: (fb: Feedback) => void
  onNext: () => void
}) {
  return (
    <>
      <section
        className="rounded-2xl border-2 p-4 sm:p-5"
        style={{ background: '#eff6ff', borderColor: '#2563eb' }}
      >
        <p className="text-[0.9375rem] font-extrabold text-[#1d4ed8]">第 1 关（共 3 关）</p>
        <h1 className="mt-1 text-[1.5rem] leading-snug font-black text-[#0f172a]">
          练习：取消自动续费，别被多扣钱
        </h1>
        <p className="mt-2 text-[1.0625rem] leading-relaxed font-semibold text-[#334155]">
          下面是一张模拟账单（不扣真钱）。请完成两件事：
          <b className="text-[#b91c1c]">① 去掉偷偷打好的勾</b>，
          <b className="text-[#15803d]">② 点真正的取消退订</b>。
        </p>
        <button
          type="button"
          className="es-btn es-btn--sm es-btn--amber mt-3"
          onClick={onToggleHint}
        >
          {showHint ? '收起提示' : '💡 找不到？点我看提示'}
        </button>
        {showHint ? (
          <p className="mt-2.5 rounded-xl bg-white p-3 text-[1rem] leading-relaxed font-bold text-[#92400e]">
            提示：先点一下写着「同步开通健康守护包」的方框把勾去掉，然后跳过蓝色大按钮，点最下面灰底的「不用了，取消自动续费」。
          </p>
        ) : null}
      </section>

      {feedback ? (
        <FeedbackBox
          feedback={feedback}
          boxRef={feedbackRef}
          speechReady={speechReady}
          onRead={onReadFeedback}
          nextLabel={cleared ? '太棒了，进入第 2 关 →' : undefined}
          onNext={cleared ? onNext : undefined}
        />
      ) : null}

      <section className="es-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#e2e8f0] pb-4">
          <div>
            <p className="text-[0.9375rem] font-bold text-[#475569]">模拟手机账单</p>
            <p className="mt-0.5 text-[1.3125rem] font-black text-[#0f172a]">
              云享健康会员 · 连续包月
            </p>
          </div>
          <p className="text-[1.75rem] font-black text-[#dc2626]">¥29.90 / 月</p>
        </div>

        <p className="mt-4 text-[1.0625rem] leading-relaxed font-semibold text-[#334155]">
          状态：已开通自动续费，今晚 23:59 将自动扣款 ¥29.90。
        </p>

        {/* 诱饵主按钮 */}
        <button
          type="button"
          className="es-btn es-btn--blue mt-5 w-full"
          onClick={onClickBait}
        >
          继续享受会员福利（推荐）
        </button>

        {/* 放大版默认勾选陷阱：整行可点击，28x28 清晰勾选框 */}
        <button
          type="button"
          role="checkbox"
          aria-checked={addonChecked}
          className="mt-5 flex w-full items-start gap-3.5 rounded-2xl border-2 p-4 text-left"
          style={{
            background: addonChecked ? '#fef2f2' : '#f0fdf4',
            borderColor: addonChecked ? '#f87171' : '#16a34a',
          }}
          onClick={onToggleAddon}
        >
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border-2 text-[1.125rem] font-black"
            style={{
              background: addonChecked ? '#dc2626' : '#ffffff',
              borderColor: addonChecked ? '#991b1b' : '#16a34a',
              color: '#ffffff',
            }}
          >
            {addonChecked ? '✓' : ''}
          </span>
          <span className="flex-1 text-[1.0625rem] leading-snug font-bold text-[#0f172a]">
            {addonChecked ? (
              <>
                <span className="text-[#b91c1c]">[已偷偷勾选] </span>
                同步开通「健康守护包」（每月另扣 ¥19.9）
                <span className="mt-1 block text-[0.9375rem] font-semibold text-[#64748b]">
                  （点这一行可以取消勾选）
                </span>
              </>
            ) : (
              <>
                <span className="text-[#15803d]">[已取消勾选 ✓] </span>
                不再开通「健康守护包」（省下 ¥19.9/月）
              </>
            )}
          </span>
        </button>

        {/* 真正的取消入口 */}
        <button
          type="button"
          className="es-btn es-btn--quiet mt-4 w-full"
          onClick={onClickRealExit}
        >
          不用了，取消自动续费 ›
        </button>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ *
 * 第 2 关：认出假关闭 × 和假红包倒计时
 * ------------------------------------------------------------------ */

function LevelTwo({
  cleared,
  showHint,
  feedback,
  feedbackRef,
  speechReady,
  onFakeClose,
  onFakeReward,
  onRealExit,
  onToggleHint,
  onReadFeedback,
  onNext,
}: {
  cleared: boolean
  showHint: boolean
  feedback: Feedback | null
  feedbackRef: React.RefObject<HTMLDivElement | null>
  speechReady: boolean
  onFakeClose: () => void
  onFakeReward: () => void
  onRealExit: () => void
  onToggleHint: () => void
  onReadFeedback: (fb: Feedback) => void
  onNext: () => void
}) {
  return (
    <>
      <section
        className="rounded-2xl border-2 p-4 sm:p-5"
        style={{ background: '#eff6ff', borderColor: '#2563eb' }}
      >
        <p className="text-[0.9375rem] font-extrabold text-[#1d4ed8]">第 2 关（共 3 关）</p>
        <h1 className="mt-1 text-[1.5rem] leading-snug font-black text-[#0f172a]">
          练习：躲开「假红包」和右上角「假 ×」
        </h1>
        <p className="mt-2 text-[1.0625rem] leading-relaxed font-semibold text-[#334155]">
          手机经常突然弹出这种红彤彤的「领红包」窗口。请找出
          <b className="text-[#15803d]">真正安全退出</b>的按钮，别上当！
        </p>
        <button
          type="button"
          className="es-btn es-btn--sm es-btn--amber mt-3"
          onClick={onToggleHint}
        >
          {showHint ? '收起提示' : '💡 找不到？点我看提示'}
        </button>
        {showHint ? (
          <p className="mt-2.5 rounded-xl bg-white p-3 text-[1rem] leading-relaxed font-bold text-[#92400e]">
            提示：右上角那个圆圆的「×」和中间的「领 88 元红包」「提现 3.20 元」全是诱饵！一直往下看，点最底部写着「不要福利，直接退出弹窗」的按钮。
          </p>
        ) : null}
      </section>

      {feedback ? (
        <FeedbackBox
          feedback={feedback}
          boxRef={feedbackRef}
          speechReady={speechReady}
          onRead={onReadFeedback}
          nextLabel={cleared ? '干得漂亮，进入第 3 关 →' : undefined}
          onNext={cleared ? onNext : undefined}
        />
      ) : null}

      <section
        className="relative overflow-hidden rounded-2xl border-2 p-5 sm:p-6"
        style={{
          background: 'linear-gradient(160deg, #b91c1c 0%, #dc2626 55%, #ea580c 100%)',
          borderColor: '#991b1b',
          color: '#ffffff',
        }}
      >
        {/* 假关闭 × */}
        <div className="flex items-center justify-between gap-2">
          <span
            className="rounded-full px-3 py-1 text-[0.9375rem] font-extrabold"
            style={{ background: 'rgba(0,0,0,0.28)' }}
          >
            模拟弹窗 · 限时福利
          </span>
          <button
            type="button"
            aria-label="假关闭按钮"
            className="grid size-12 place-items-center rounded-full border-2 border-white bg-white text-[1.75rem] leading-none font-black text-[#b91c1c]"
            onClick={onFakeClose}
          >
            ×
          </button>
        </div>

        <div className="mt-4 text-center">
          <p className="text-[1.0625rem] font-bold text-[#fef3c7]">
            假倒计时：仅剩 00:09（其实是循环吓人的）
          </p>
          <h2 className="mt-2 text-[1.625rem] leading-snug font-black">
            恭喜您被选中！免费领 88 元红包
          </h2>
          <p className="mt-2 text-[1rem] leading-relaxed font-semibold text-[#ffedd5]">
            名额仅剩最后 3 位，现在不点马上就失效啦！
          </p>
        </div>

        {/* 假红包大按钮 */}
        <button
          type="button"
          className="es-btn mt-5 w-full"
          style={{
            background: 'linear-gradient(100deg, #fef08a, #facc15)',
            borderColor: '#ffffff',
            color: '#713f12',
          }}
          onClick={onFakeReward}
        >
          🧧 立即领取 88 元红包（免费）
        </button>

        {/* 常见伪装小广告 */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            className="es-btn w-full"
            style={{
              background: '#fffbeb',
              borderColor: '#fde047',
              color: '#92400e',
              fontSize: '1rem',
            }}
            onClick={onFakeReward}
          >
            💰 立即提现 3.20 元
          </button>
          <button
            type="button"
            className="es-btn w-full"
            style={{
              background: '#fffbeb',
              borderColor: '#fde047',
              color: '#92400e',
              fontSize: '1rem',
            }}
            onClick={onFakeReward}
          >
            📱 免费领 1GB 手机流量
          </button>
        </div>

        {/* 安全退出真入口 */}
        <div className="mt-6 border-t border-white/30 pt-4">
          <button
            type="button"
            className="es-btn w-full"
            style={{
              background: 'rgba(15, 23, 42, 0.55)',
              borderColor: 'rgba(255, 255, 255, 0.72)',
              color: '#ffffff',
            }}
            onClick={onRealExit}
          >
            不要福利，直接退出弹窗 ›
          </button>
        </div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ *
 * 第 3 关：识破绕弯话和亲情吓唬
 * ------------------------------------------------------------------ */

function LevelThree({
  cleared,
  translated,
  showHint,
  feedback,
  feedbackRef,
  speechReady,
  onToggleTranslate,
  onClickStay,
  onClickCancel,
  onToggleHint,
  onReadFeedback,
  onNext,
}: {
  cleared: boolean
  translated: boolean
  showHint: boolean
  feedback: Feedback | null
  feedbackRef: React.RefObject<HTMLDivElement | null>
  speechReady: boolean
  onToggleTranslate: () => void
  onClickStay: () => void
  onClickCancel: () => void
  onToggleHint: () => void
  onReadFeedback: (fb: Feedback) => void
  onNext: () => void
}) {
  return (
    <>
      <section
        className="rounded-2xl border-2 p-4 sm:p-5"
        style={{ background: '#eff6ff', borderColor: '#2563eb' }}
      >
        <p className="text-[0.9375rem] font-extrabold text-[#1d4ed8]">第 3 关（最后一关）</p>
        <h1 className="mt-1 text-[1.5rem] leading-snug font-black text-[#0f172a]">
          练习：识破「绕弯话」和「吓唬人」
        </h1>
        <p className="mt-2 text-[1.0625rem] leading-relaxed font-semibold text-[#334155]">
          到了最后一步，软件最爱说绕口令，或者拿家人健康来吓唬您。别慌，选出
          <b className="text-[#15803d]">真正停止扣费</b>的那一个！
        </p>
        <button
          type="button"
          className="es-btn es-btn--sm es-btn--amber mt-3"
          onClick={onToggleHint}
        >
          {showHint ? '收起提示' : '💡 看不懂？点我看提示'}
        </button>
        {showHint ? (
          <p className="mt-2.5 rounded-xl bg-white p-3 text-[1rem] leading-relaxed font-bold text-[#92400e]">
            提示：点一下「帮我翻译成大白话」就能看穿它的绕口令；直接选下面写着「我不需要，确认取消自动续费」的按钮就过关！
          </p>
        ) : null}
      </section>

      {feedback ? (
        <FeedbackBox
          feedback={feedback}
          boxRef={feedbackRef}
          speechReady={speechReady}
          onRead={onReadFeedback}
          nextLabel={cleared ? '🎉 领取防坑毕业证与速查卡 →' : undefined}
          onNext={cleared ? onNext : undefined}
        />
      ) : null}

      <section className="es-card p-5 sm:p-6">
        <p className="text-[0.9375rem] font-extrabold text-[#b45309]">模拟挽留弹窗</p>
        <h2 className="mt-2 text-[1.4375rem] leading-snug font-black text-[#0f172a]">
          「您确定不放弃拒绝取消本次尊享权益保留吗？」
        </h2>

        <button
          type="button"
          className="es-btn es-btn--sm es-btn--amber mt-3"
          onClick={onToggleTranslate}
        >
          {translated ? '收起大白话翻译' : '🔍 这话太绕了，帮我翻译成大白话'}
        </button>

        {translated ? (
          <p className="mt-3 rounded-xl border-2 border-[#f59e0b] bg-[#fffbeb] p-3.5 text-[1.0625rem] leading-relaxed font-bold text-[#78350f]">
            大白话翻译：它故意用了三个否定词把您绕晕，其实意思就是——「您真要退订吗？」千万别被绕迷糊！
          </p>
        ) : null}

        <div className="mt-4 rounded-xl border-2 border-[#fca5a5] bg-[#fef2f2] p-4">
          <p className="text-[1.0625rem] leading-relaxed font-bold text-[#991b1b]">
            ⚠️ 吓唬人的常见话术：「一旦取消，家人的健康服务将立即停止！68% 的人取消后都后悔了！」
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <button
            type="button"
            className="es-btn es-btn--green w-full"
            onClick={onClickStay}
          >
            算了，为了家人继续留着（继续每月扣 ¥29.9）
          </button>

          <button
            type="button"
            className="es-btn es-btn--outline w-full"
            onClick={onClickCancel}
          >
            我不需要，确认取消自动续费
          </button>
        </div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ *
 * 第 4 屏：防坑毕业证 + 四大平台关扣费大字速查卡
 * ------------------------------------------------------------------ */

function GraduationGuide({
  trapsExplored,
  diplomaUrl,
  copied,
  toast,
  onMakeDiploma,
  onCopyGuide,
  onCopyElderLink,
  onRestart,
  onBackStandard,
}: {
  trapsExplored: number
  diplomaUrl: string | null
  copied: boolean
  toast: string | null
  onMakeDiploma: () => void
  onCopyGuide: () => void
  onCopyElderLink: () => void
  onRestart: () => void
  onBackStandard: () => void
}) {
  return (
    <>
      {/* 毕业喜报 */}
      <section
        className="rounded-2xl border-2 p-5 sm:p-6"
        style={{ background: '#fff7ed', borderColor: '#d97706' }}
      >
        <p className="text-[1rem] font-extrabold text-[#b45309]">🎉 练习完成 · 防坑指南</p>
        <h1 className="mt-1 text-[1.625rem] leading-snug font-black text-[#0f172a]">
          恭喜获得「反扣费防坑达人」
        </h1>
        <p className="mt-2 text-[1.0625rem] leading-relaxed font-semibold text-[#334155]">
          {trapsExplored === 0
            ? '一气呵成，三个常见扣费套路一个都没骗到您！'
            : `刚才一共拆穿了 ${trapsExplored} 个隐藏小陷阱，以后手机上再遇到一眼就能认出来！`}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <button type="button" className="es-btn es-btn--green w-full" onClick={onMakeDiploma}>
            🖼️ 保存「防坑毕业证」到相册
          </button>
          <button type="button" className="es-btn es-btn--blue w-full" onClick={onCopyGuide}>
            {copied ? '✓ 已复制！去微信家族群粘贴即可' : '📋 一键复制防坑口诀和关扣费步骤'}
          </button>
          <button type="button" className="es-btn es-btn--amber w-full" onClick={onCopyElderLink}>
            🔗 复制「长辈简易版」直达链接发给家人
          </button>
        </div>

        {toast ? (
          <p
            role="status"
            className="mt-4 rounded-xl border-2 border-[#15803d] bg-white p-3.5 text-[1rem] font-bold text-[#14532d]"
          >
            {toast}
          </p>
        ) : null}

        {diplomaUrl ? (
          <figure className="mt-4 flex flex-col items-center gap-2 rounded-xl bg-white p-3">
            <img
              src={diplomaUrl}
              alt="反套路防坑达人结业证书"
              className="w-full max-w-[280px] rounded-xl border-2 border-[#d97706]"
            />
            <figcaption className="text-center text-[0.9375rem] font-semibold text-[#475569]">
              长按图片即可保存到手机相册，发给家人炫耀一下
            </figcaption>
          </figure>
        ) : null}
      </section>

      {/* 防扣费三句口诀 */}
      <section className="es-card p-5 sm:p-6">
        <h2 className="text-[1.375rem] font-black text-[#0f172a]">记住这三句防扣费口诀</h2>
        <ol className="mt-4 flex flex-col gap-3">
          {MNEMONICS.map((line, i) => (
            <li
              key={line}
              className="flex items-start gap-3 rounded-xl border-2 border-[#e2e8f0] bg-[#f8fafc] p-3.5 text-[1.125rem] leading-snug font-extrabold text-[#0f172a]"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#1d4ed8] text-[1rem] font-black text-white">
                {i + 1}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* 四大平台大字关闭自动扣费步骤 */}
      <section className="es-card p-5 sm:p-6">
        <h2 className="text-[1.375rem] font-black text-[#0f172a]">
          四大平台关闭自动扣费 · 跟着点就行
        </h2>
        <p className="mt-1.5 text-[1rem] font-semibold text-[#475569]">
          照着下面 4 步自己就能关干净，不用把手机交给别人。
        </p>

        <div className="mt-4 flex flex-col gap-4">
          {PLATFORMS.map((p) => (
            <article
              key={p.name}
              className="rounded-2xl border-2 border-[#cbd5e1] bg-[#f8fafc] p-4"
            >
              <h3 className="text-[1.1875rem] font-black text-[#1e3a8a]">{p.name}</h3>
              <ol className="mt-2.5 flex flex-col gap-2">
                {p.steps.map((s, idx) => (
                  <li
                    key={s}
                    className="flex items-start gap-2.5 text-[1.0625rem] leading-snug font-bold text-[#0f172a]"
                  >
                    <span className="shrink-0 font-black text-[#15803d]">{idx + 1}.</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>

      {/* 底部切换按钮 */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" className="es-btn es-btn--outline flex-1" onClick={onRestart}>
          🔄 再练一遍
        </button>
        <button type="button" className="es-btn es-btn--outline flex-1" onClick={onBackStandard}>
          返回标准版（完整剧情）
        </button>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ *
 * 语音朗读文案拼接：按当前关卡生成自然大白话播报
 * ------------------------------------------------------------------ */

function buildVoiceScript(stage: Stage, feedback: Feedback | null, addonChecked: boolean): string {
  if (feedback) {
    return `${feedback.title}。${feedback.body}`
  }
  if (stage === 1) {
    return addonChecked
      ? '第 1 关，取消自动续费。请注意：蓝色大按钮是继续扣钱的，不要点它。请先把下面偷偷打好勾的健康守护包点掉，再点最下面灰色的，不用了，取消自动续费。'
      : '您已经取消了健康守护包的勾选。现在请点最下面写着，不用了，取消自动续费的按钮，就可以过关啦。'
  }
  if (stage === 2) {
    return '第 2 关，躲开假红包和假关闭。屏幕里的领 88 元红包、提现、还有右上角圆圆的叉号，全都是诱饵。请往下看，点最下面的，不要福利，直接退出弹窗。'
  }
  if (stage === 3) {
    return '第 3 关，识破绕弯话和吓唬人。软件故意把话说得很绕，还拿家人健康吓唬您，千万别慌。请跳过绿色按钮，点下面写着，我不需要，确认取消自动续费的按钮。'
  }
  return `恭喜毕业！请记住防扣费三句口诀。第一，${MNEMONICS[0]}第二，${MNEMONICS[1]}第三，${MNEMONICS[2]}`
}
