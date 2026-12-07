import { useEffect, useRef } from 'react'
import { useGame } from '../store/gameStore'

const ESCAPE_TITLE = '⚠️ 别逃跑！自动扣费仍在倒计时'

/** 窗口失焦要持续这么久才判定成「真的走开了」 */
const BLUR_AWAY_MS = 4000

export interface MetaTrapsOptions {
  /** 只有第 2、3 幕才配得上这套浏览器级挽留手段 */
  armed: boolean
  /** 切回标签页时的回调，参数是累计切走次数 */
  onTabReturn?: (count: number) => void
}

let bannerPrinted = false

/* 给真·F12 观众准备的留存引擎警告与致敬彩蛋，每次页面加载只打一次。 */
function printConsoleBanner(): void {
  if (bannerPrinted) return
  bannerPrinted = true

  const box = 'background:#0b0406;color:#ff2d55;padding:3px 10px;border-radius:3px;font-weight:700'
  const dim = 'background:#0b0406;color:#86cfe3;padding:2px 8px;border-radius:3px'
  const plain = 'color:#b26300'

  console.log('%c 增长留存引擎 v4.2 · 会话已接管 ', box)
  console.log(
    '%c> 你正在阅读控制台。太好了，这类用户的 30 日留存率高出平均值 41%。',
    dim,
  )
  console.log('%c> 别去翻 src/store/gameStore.tsx，那只会让你更清醒。', dim)
  console.log(
    '%c彩蛋 · 致敬每一位被迫把「取消」按钮做成 11px 灰色的设计师：你们本可以做得更体面。',
    plain,
  )
}

/**
 * 浏览器原生层的 Meta 陷阱：标签页标题劫持 + 离开计数 + 控制台彩蛋。
 * 只在 armed 为真（第 2、3 幕）时生效，卸载时恢复原始标题。
 *
 * 桌面端有两种「走开」：切标签页（visibilitychange，铁证）和切到别的窗口
 * （只有 blur，地址栏／DevTools 一闪而过也会触发）。所以 blur 那条要够久才算，
 * 否则玩家按个 F12 就被记成逃跑未遂。
 */
export function useMetaTraps({ armed, onTabReturn }: MetaTrapsOptions): void {
  const { bump } = useGame()
  const originalTitle = useRef(document.title)
  const armedRef = useRef(armed)
  const returnRef = useRef(onTabReturn)
  const escapeCount = useRef(0)
  /** 0 = 此刻人就在这儿；否则是离开时刻的时间戳 */
  const awayAt = useRef(0)
  const awayKind = useRef<'hide' | 'blur'>('blur')

  armedRef.current = armed
  returnRef.current = onTabReturn

  useEffect(() => {
    printConsoleBanner()
    originalTitle.current = document.title

    const leave = (kind: 'hide' | 'blur') => {
      if (!armedRef.current) return
      /* 已经记着离开了：先切窗口再切标签页时，铁证要覆盖弱证据，
         计时起点保留在第一次失焦（人确实是那时候走的），但标题此刻必须劫走。 */
      if (awayAt.current !== 0) {
        if (kind === 'hide' && awayKind.current !== 'hide') {
          awayKind.current = 'hide'
          document.title = ESCAPE_TITLE
        }
        return
      }
      awayAt.current = Date.now()
      awayKind.current = kind
      if (kind === 'hide') document.title = ESCAPE_TITLE
    }

    const comeBack = () => {
      if (document.hidden) return
      const started = awayAt.current
      awayAt.current = 0
      if (document.title === ESCAPE_TITLE) document.title = originalTitle.current
      if (!armedRef.current || started === 0) return
      /* 切标签页是铁证；只是窗口失焦，得真的走开一阵子才算，别让按 F12 变成逃跑 */
      if (awayKind.current === 'blur' && Date.now() - started < BLUR_AWAY_MS) return
      escapeCount.current += 1
      bump('tabSwitchCount')
      returnRef.current?.(escapeCount.current)
    }

    const onVisibility = () => {
      if (document.hidden) leave('hide')
      else comeBack()
    }
    const onBlur = () => {
      if (!document.hidden) leave('blur')
    }
    const onFocus = () => comeBack()

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.title = originalTitle.current
      awayAt.current = 0
    }
  }, [bump])

  /* 中途解除武装（例如玩家跳幕）时，立刻把标题还回去 */
  useEffect(() => {
    if (!armed && document.title === ESCAPE_TITLE) document.title = originalTitle.current
  }, [armed])
}
