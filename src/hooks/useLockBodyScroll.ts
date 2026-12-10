import { useEffect } from 'react'

/**
 * 全屏弹窗 / 遮罩打开时锁定底层页面滚动，彻底消除移动端「双重滚动 + 滚动穿透」。
 * 同时锁定 html 与 body（兼容 iOS WKWebView 与 Android WebView），支持多层浮层引用计数。
 */
let lockCount = 0
let savedHtmlOverflow = ''
let savedBodyOverflow = ''

export function useLockBodyScroll(locked: boolean): void {
  useEffect(() => {
    if (!locked) return
    if (lockCount === 0) {
      savedHtmlOverflow = document.documentElement.style.overflow
      savedBodyOverflow = document.body.style.overflow
      document.documentElement.style.overflow = 'hidden'
      document.body.style.overflow = 'hidden'
    }
    lockCount += 1
    return () => {
      lockCount = Math.max(0, lockCount - 1)
      if (lockCount === 0) {
        document.documentElement.style.overflow = savedHtmlOverflow
        document.body.style.overflow = savedBodyOverflow
      }
    }
  }, [locked])
}
