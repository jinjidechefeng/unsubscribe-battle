/**
 * 浏览器原生中文语音朗读（Web Speech API · 零外部请求、零后端）：
 * - 优先挑选中文普通话音色，语速放慢至 0.88 方便长辈听清；
 * - 若当前浏览器/WebView 不支持 speechSynthesis，`isSpeechSupported()` 返回 false，UI 自动隐藏朗读按钮。
 */

export function isSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false
  return (
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

function pickZhVoice(): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis.getVoices()
    if (!voices || voices.length === 0) return null
    return (
      voices.find((v) => /zh[-_]CN/i.test(v.lang) && v.localService) ??
      voices.find((v) => /zh[-_]CN/i.test(v.lang)) ??
      voices.find((v) => /^zh/i.test(v.lang)) ??
      null
    )
  } catch {
    return null
  }
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    /* 忽略旧宿主异常 */
  }
}

export function speakZh(text: string, onEnd?: () => void): boolean {
  if (!isSpeechSupported()) return false
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return false

  try {
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(clean)
    utter.lang = 'zh-CN'
    utter.rate = 0.88
    utter.pitch = 1
    const voice = pickZhVoice()
    if (voice) utter.voice = voice
    utter.onend = () => onEnd?.()
    utter.onerror = () => onEnd?.()
    window.speechSynthesis.speak(utter)
    return true
  } catch {
    onEnd?.()
    return false
  }
}
